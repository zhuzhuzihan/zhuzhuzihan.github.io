import {
  COURSE_COLORS, DEFAULT_SETTINGS, WEEKDAY_NAMES, WEEKDAY_SHORT,
  addDays, buildIcs, courseMatchesWeek, detectConflict, formatCountdown,
  generateTimeSlots, getCoursesForDay, getCurrentCourse, getNextCourse,
  getEffectiveCourseTime, getTimeStatus, getWeekInfo, localDateString, normalizeConfig,
  normalizeSettings, startOfWeek, timeToMinutes, validateCourseTime, validateSettings, weekModeLabel,
} from './schedule-core.js'

const STORAGE_KEYS = { settings: 'scheduleSettings', courses: 'courses', presets: 'presetCourses' }

function el(tag, className = '', text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined) node.textContent = text
  return node
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  use.setAttribute('href', `#i-${name}`)
  svg.appendChild(use)
  return svg
}

function pad(value) { return String(value).padStart(2, '0') }
function formatDate(date) { return `${date.getMonth() + 1}月${date.getDate()}日` }
function formatShortDate(date) { return `${pad(date.getMonth() + 1)}/${pad(date.getDate())}` }
function showAlert(node, message) {
  node.textContent = message
  node.hidden = !message
}

class ScheduleManager {
  constructor() {
    this.storageIssues = []
    const rawSettings = this.readStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
    const rawCourses = this.readStorage(STORAGE_KEYS.courses, {})
    const rawPresets = this.readStorage(STORAGE_KEYS.presets, [])
    try {
      const normalized = normalizeConfig({ s: rawSettings, c: rawCourses, p: rawPresets })
      this.settings = normalized.settings
      this.courses = normalized.courses
      this.presetCourses = normalized.presetCourses
    } catch (error) {
      this.settings = { ...DEFAULT_SETTINGS }
      this.courses = {}
      this.presetCourses = []
      this.storageIssues.push(`本地数据已重置：${error.message}`)
    }
    this.timeSlots = generateTimeSlots(this.settings)
    this.weekInfo = getWeekInfo(this.settings)
    this.selectedWeek = this.weekInfo.currentWeek
    this.selectedDay = new Date().getDay() || 7
    this.searchQuery = ''
    this.weekModeFilter = 'all'
    this.pendingImport = null
    this.lastStatusMinute = -1
    this.todayKey = localDateString()
    this.init()
  }

  readStorage(key, fallback) {
    try {
      const value = localStorage.getItem(key)
      return value ? JSON.parse(value) : fallback
    } catch (error) {
      this.storageIssues.push(`${key} 读取失败，已使用默认数据`)
      return fallback
    }
  }

  init() {
    let savedTheme = 'system'
    try { savedTheme = localStorage.getItem('scheduleTheme') || 'system' } catch (error) { this.storageIssues.push('外观偏好读取失败') }
    this.applyTheme(savedTheme)
    this.populateStaticControls()
    this.bindEvents()
    this.renderAll()
    this.startClock()
    if (this.storageIssues.length) this.toast(this.storageIssues[0], 'error')
    this.checkUrlConfig()
  }

  populateStaticControls() {
    const daySelect = document.getElementById('courseDay')
    const timeSelect = document.getElementById('courseTime')
    daySelect.replaceChildren(...Array.from({ length: 7 }, (_, index) => {
      const option = el('option', '', WEEKDAY_NAMES[index + 1])
      option.value = index + 1
      return option
    }))
    this.updateCourseTimeOptions(timeSelect)
    const colors = document.getElementById('courseColors')
    colors.replaceChildren(...COURSE_COLORS.map((color, index) => {
      const label = el('label', 'color-option')
      label.style.setProperty('--swatch', color)
      label.title = color
      const input = el('input')
      input.type = 'radio'
      input.name = 'courseColor'
      input.value = color
      input.checked = index === 0
      input.setAttribute('aria-label', `课程颜色 ${index + 1}`)
      label.appendChild(input)
      return label
    }))
  }

  updateCourseTimeOptions(select = document.getElementById('courseTime')) {
    const current = select.value
    const day = Number(document.getElementById('courseDay')?.value || this.selectedDay)
    select.replaceChildren(...this.timeSlots.map((slot) => {
      const existing = this.courses[`${day}-${slot.index}`]
      const option = el('option', '', `${slot.label} · ${slot.start}–${slot.end}${existing ? ` · 已有：${existing.name}` : ''}`)
      option.value = slot.index
      return option
    }))
    if (this.timeSlots.some((slot) => String(slot.index) === current)) select.value = current
  }

  bindEvents() {
    document.querySelectorAll('[data-open-settings]').forEach((button) => button.addEventListener('click', () => this.openSettings()))
    document.querySelectorAll('[data-open-library]').forEach((button) => button.addEventListener('click', () => this.openLibrary()))
    document.querySelectorAll('[data-open-import]').forEach((button) => button.addEventListener('click', () => this.openImport()))
    document.querySelectorAll('[data-add-course]').forEach((button) => button.addEventListener('click', () => this.openCourse()))
    document.getElementById('mobileAddCourse').addEventListener('click', () => this.openCourse(this.selectedDay))
    document.getElementById('themeSelect').addEventListener('change', (event) => this.applyTheme(event.target.value))
    document.getElementById('prevWeek').addEventListener('click', () => this.changeWeek(-1))
    document.getElementById('nextWeek').addEventListener('click', () => this.changeWeek(1))
    document.getElementById('currentWeekButton').addEventListener('click', () => this.changeWeek(0))
    document.getElementById('weekSelect').addEventListener('change', (event) => {
      this.selectedWeek = Number(event.target.value)
      this.renderSchedule()
    })
    document.getElementById('courseSearch').addEventListener('input', (event) => {
      this.searchQuery = event.target.value
      this.renderSchedule()
    })
    document.getElementById('weekModeFilter').addEventListener('change', (event) => {
      this.weekModeFilter = event.target.value
      this.renderSchedule()
    })
    document.getElementById('courseForm').addEventListener('submit', (event) => { event.preventDefault(); this.saveCourse() })
    document.getElementById('deleteCourseButton').addEventListener('click', () => this.deleteCurrentCourse())
    document.getElementById('coursePreset').addEventListener('change', (event) => this.fillCourseFromPreset(event.target.value))
    ;['courseDay', 'courseTime', 'courseWeekMode'].forEach((id) => document.getElementById(id).addEventListener('change', () => this.updateCourseConflict()))
    document.getElementById('courseDay').addEventListener('change', () => this.updateCourseTimeOptions())
    document.getElementById('courseTime').addEventListener('change', () => this.updateCustomTimeFields())
    document.getElementById('courseCustomTime').addEventListener('change', () => this.updateCustomTimeFields())
    ;['courseCustomStart', 'courseCustomEnd'].forEach((id) => document.getElementById(id).addEventListener('change', () => this.updateCourseConflict()))
    document.getElementById('settingsForm').addEventListener('submit', (event) => { event.preventDefault(); this.saveSettings() })
    document.getElementById('settingsForm').addEventListener('input', () => this.renderTimePreview())
    ;['startTime', 'endTime', 'duration', 'breakTime', 'maxClasses', 'lunchStart', 'lunchEnd', 'dinnerStartTime', 'dinnerEndTime', 'eveningStudyStartTime', 'eveningStudyEndTime', 'eveningStudyDuration', 'eveningStudyBreak', 'maxEveningClasses'].forEach((id) => {
      document.getElementById(id).addEventListener('change', () => {
        const overrides = this.readGlobalTimeSlots()
        this.renderGlobalTimeEditor(overrides)
        this.renderTimePreview()
      })
    })
    document.getElementById('presetForm').addEventListener('submit', (event) => { event.preventDefault(); this.savePreset() })
    document.getElementById('cancelPresetEdit').addEventListener('click', () => this.resetPresetForm())
    document.getElementById('librarySearch').addEventListener('input', (event) => this.renderLibrary(event.target.value))
    document.getElementById('chooseImportFile').addEventListener('click', () => document.getElementById('importFile').click())
    document.getElementById('importFile').addEventListener('change', async (event) => {
      const file = event.target.files?.[0]
      if (!file) return
      try {
        document.getElementById('importTextarea').value = await file.text()
        showAlert(document.getElementById('importError'), '')
      } catch (error) {
        showAlert(document.getElementById('importError'), '文件读取失败，请重新选择')
      }
      event.target.value = ''
    })
    document.getElementById('pasteImportButton').addEventListener('click', () => this.pasteImport())
    document.getElementById('confirmImportButton').addEventListener('click', () => this.importFromTextarea())
    document.getElementById('backupButton').addEventListener('click', () => this.openExport())
    document.getElementById('downloadJsonButton').addEventListener('click', () => this.downloadBackup())
    document.getElementById('copyCompressedButton').addEventListener('click', () => this.copyCompressed())
    document.getElementById('copyShareLinkButton').addEventListener('click', () => this.copyShareLink())
    document.getElementById('exportIcsButton').addEventListener('click', () => this.exportIcs())
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (this.themeMode === 'system') this.applyTheme('system')
    })
  }

  applyTheme(mode) {
    this.themeMode = ['light', 'dark', 'system'].includes(mode) ? mode : 'system'
    const dark = this.themeMode === 'dark' || (this.themeMode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.getElementById('themeSelect').value = this.themeMode
    document.querySelector('meta[name="theme-color"]').content = dark ? '#141511' : '#f4f2ec'
    try { localStorage.setItem('scheduleTheme', this.themeMode) } catch (error) { /* theme remains available for this visit */ }
  }

  snapshot() {
    return { settings: { ...this.settings }, courses: structuredClone(this.courses), presetCourses: structuredClone(this.presetCourses) }
  }

  commitState(next, successMessage = '') {
    const normalized = normalizeConfig({ s: next.settings, c: next.courses, p: next.presetCourses })
    const previous = this.snapshot()
    this.settings = normalized.settings
    this.courses = normalized.courses
    this.presetCourses = normalized.presetCourses
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(this.settings))
      localStorage.setItem(STORAGE_KEYS.courses, JSON.stringify(this.courses))
      localStorage.setItem(STORAGE_KEYS.presets, JSON.stringify(this.presetCourses))
      this.timeSlots = generateTimeSlots(this.settings)
      this.weekInfo = getWeekInfo(this.settings)
      this.selectedWeek = Math.min(this.selectedWeek, this.weekInfo.totalWeeks)
      this.renderAll()
      if (successMessage) this.toast(successMessage)
      return true
    } catch (error) {
      console.error('保存课表失败', error)
      this.settings = previous.settings
      this.courses = previous.courses
      this.presetCourses = previous.presetCourses
      this.timeSlots = generateTimeSlots(this.settings)
      try {
        localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(this.settings))
        localStorage.setItem(STORAGE_KEYS.courses, JSON.stringify(this.courses))
        localStorage.setItem(STORAGE_KEYS.presets, JSON.stringify(this.presetCourses))
      } catch (rollbackError) { console.error('回滚本地存储失败', rollbackError) }
      this.toast('保存失败，本次修改已撤销。请查看浏览器控制台。', 'error')
      return false
    }
  }

  renderAll() {
    this.timeSlots = generateTimeSlots(this.settings)
    this.weekInfo = getWeekInfo(this.settings)
    this.updateSettingsDisplay()
    this.updatePresetCourseSelect()
    this.renderSchedule()
    this.renderLibrary(document.getElementById('librarySearch').value)
    this.renderOrphans()
    this.renderStatus()
  }

  renderSchedule() {
    this.weekInfo = getWeekInfo(this.settings)
    this.selectedWeek = Math.max(1, Math.min(this.weekInfo.totalWeeks, this.selectedWeek))
    const weekSelect = document.getElementById('weekSelect')
    weekSelect.replaceChildren(...Array.from({ length: this.weekInfo.totalWeeks }, (_, index) => {
      const option = el('option', '', `第 ${index + 1} 周`)
      option.value = index + 1
      return option
    }))
    weekSelect.value = this.selectedWeek
    document.getElementById('prevWeek').disabled = this.selectedWeek <= 1
    document.getElementById('nextWeek').disabled = this.selectedWeek >= this.weekInfo.totalWeeks
    document.getElementById('currentWeekButton').hidden = this.selectedWeek === this.weekInfo.currentWeek

    const baseMonday = this.weekInfo.hasCalendar
      ? addDays(startOfWeek(new Date(`${this.settings.semesterStartDate}T00:00:00`)), (this.selectedWeek - 1) * 7)
      : addDays(this.weekInfo.weekStart, (this.selectedWeek - 1) * 7)
    this.visibleMonday = baseMonday
    this.renderWeekStrip(baseMonday)
    this.renderTable(baseMonday)
    this.renderMobile(baseMonday)
    this.renderStats()
    this.renderCalendarNotice()
  }

  changeWeek(amount) {
    this.selectedWeek = amount === 0 ? this.weekInfo.currentWeek : this.selectedWeek + amount
    this.renderSchedule()
  }

  renderCalendarNotice() {
    const notice = document.getElementById('calendarNotice')
    if (!this.weekInfo.hasCalendar) {
      notice.className = 'calendar-notice'
      showAlert(notice, '尚未设置开学日期：当前按第 1 周展示，单双周暂不参与过滤。填写开学日期后即可启用完整学期日历。')
    } else if (this.weekInfo.isVacation) {
      notice.className = 'calendar-notice is-warning'
      showAlert(notice, `当前不在学期范围内（第 ${this.weekInfo.calendarWeek} 周），实时状态已暂停。你仍可预览第 1–${this.weekInfo.totalWeeks} 周。`)
    } else {
      showAlert(notice, '')
    }
  }

  filteredCourses(day) {
    return getCoursesForDay(this.courses, day, this.timeSlots, this.selectedWeek, this.weekInfo.hasCalendar, this.searchQuery)
      .filter((item) => this.weekModeFilter === 'all' || item.weekMode === this.weekModeFilter)
  }

  renderWeekStrip(monday) {
    const strip = document.getElementById('weekStrip')
    strip.replaceChildren(...Array.from({ length: 7 }, (_, index) => {
      const date = addDays(monday, index)
      const day = index + 1
      const button = el('button', 'week-day')
      button.type = 'button'
      if (localDateString(date) === localDateString()) button.classList.add('today')
      if (day === this.selectedDay) button.classList.add('selected')
      button.append(el('span', '', `周${WEEKDAY_SHORT[day % 7]}`), el('strong', '', date.getDate()), el('small', '', this.filteredCourses(day).length ? `${this.filteredCourses(day).length} 节` : '空闲'))
      button.setAttribute('aria-label', `${formatDate(date)} 周${WEEKDAY_SHORT[day % 7]}，${this.filteredCourses(day).length} 节课`)
      button.addEventListener('click', () => {
        this.selectedDay = day
        this.renderWeekStrip(monday)
        this.renderMobile(monday)
      })
      return button
    }))
  }

  renderTable(monday) {
    const head = document.getElementById('scheduleHead')
    head.replaceChildren(el('th', '', '节次 / 时间'))
    for (let day = 1; day <= 7; day += 1) {
      const date = addDays(monday, day - 1)
      const th = el('th', '', `周${WEEKDAY_SHORT[day % 7]}`)
      th.scope = 'col'
      if (localDateString(date) === localDateString()) th.classList.add('is-today')
      th.appendChild(el('small', '', formatShortDate(date)))
      head.appendChild(th)
    }
    const body = document.getElementById('scheduleBody')
    body.replaceChildren(...this.timeSlots.map((slot) => {
      const row = el('tr')
      const timeCell = el('td', `time-cell${slot.type === 'evening' ? ' evening' : ''}`)
      timeCell.append(el('strong', '', slot.label), el('span', '', `${slot.start}–${slot.end}`))
      row.appendChild(timeCell)
      for (let day = 1; day <= 7; day += 1) {
        const cell = el('td', 'schedule-cell')
        if (localDateString(addDays(monday, day - 1)) === localDateString()) cell.classList.add('is-today')
        const course = this.courses[`${day}-${slot.index}`]
        const visible = course && courseMatchesWeek(course, this.selectedWeek, this.weekInfo.hasCalendar)
          && (this.weekModeFilter === 'all' || course.weekMode === this.weekModeFilter)
          && (!this.searchQuery.trim() || `${course.name} ${course.teacher} ${course.location} ${course.description}`.toLocaleLowerCase().includes(this.searchQuery.trim().toLocaleLowerCase()))
        cell.appendChild(visible ? this.createCourseButton(course, day, slot.index, false) : this.createAddButton(day, slot.index, false))
        row.appendChild(cell)
      }
      return row
    }))
    const hasCourses = Object.keys(this.courses).some((key) => {
      const [day, index] = key.split('-').map(Number)
      return this.timeSlots[index] && this.filteredCourses(day).some((item) => item.timeIndex === index)
    })
    document.getElementById('scheduleEmpty').hidden = hasCourses
  }

  createCourseButton(course, day, timeIndex, mobile) {
    const slot = this.timeSlots[timeIndex]
    const timeInfo = getEffectiveCourseTime(course, slot)
    const button = el('button', mobile ? 'mobile-course' : 'course-card')
    button.type = 'button'
    button.style.setProperty('--course-color', course.color || COURSE_COLORS[0])
    button.setAttribute('aria-label', `编辑${WEEKDAY_NAMES[day]}${slot.label} ${course.name}，${timeInfo.start}至${timeInfo.end}`)
    if (mobile) {
      const time = el('span', 'mobile-course-time')
      time.append(el('b', '', timeInfo.isCustom ? '自定义' : slot.label), el('span', '', `${timeInfo.start}–${timeInfo.end}`))
      const info = el('span', 'mobile-course-info')
      info.append(el('strong', '', course.name), el('span', '', [course.teacher, course.location].filter(Boolean).join(' · ') || weekModeLabel(course.weekMode)))
      button.append(time, info, icon('edit'))
    } else {
      button.append(el('strong', '', course.name))
      if (course.teacher) button.appendChild(el('span', '', course.teacher))
      if (course.location) button.appendChild(el('span', '', course.location))
      button.appendChild(el('em', '', `${weekModeLabel(course.weekMode)} · ${timeInfo.start}–${timeInfo.end}${timeInfo.isCustom ? ' · 自定义' : ''}`))
    }
    button.addEventListener('click', () => this.openCourse(day, timeIndex))
    return button
  }

  createAddButton(day, timeIndex, mobile) {
    const button = el('button', mobile ? 'button button-ghost' : 'add-cell')
    button.type = 'button'
    button.textContent = mobile ? '+ 添加课程' : '+'
    button.setAttribute('aria-label', `添加${WEEKDAY_NAMES[day]}${this.timeSlots[timeIndex].label}课程`)
    button.addEventListener('click', () => this.openCourse(day, mobile ? undefined : timeIndex))
    return button
  }

  renderMobile(monday) {
    const tabs = document.getElementById('dayTabs')
    tabs.replaceChildren(...Array.from({ length: 7 }, (_, index) => {
      const day = index + 1
      const button = el('button', day === this.selectedDay ? 'active' : '', `周${WEEKDAY_SHORT[day % 7]}`)
      button.type = 'button'
      button.id = `day-tab-${day}`
      button.setAttribute('role', 'tab')
      button.setAttribute('aria-selected', String(day === this.selectedDay))
      button.setAttribute('aria-controls', 'mobileCourseList')
      button.addEventListener('click', () => {
        this.selectedDay = day
        this.renderWeekStrip(monday)
        this.renderMobile(monday)
      })
      return button
    }))
    const date = addDays(monday, this.selectedDay - 1)
    document.getElementById('mobileDayLabel').textContent = WEEKDAY_NAMES[this.selectedDay]
    document.getElementById('mobileDayDate').textContent = formatDate(date)
    const courses = this.filteredCourses(this.selectedDay)
    document.getElementById('mobileCourseCount').textContent = `${courses.length} 节课`
    const list = document.getElementById('mobileCourseList')
    list.setAttribute('aria-labelledby', `day-tab-${this.selectedDay}`)
    if (!courses.length) {
      const empty = el('div', 'mobile-empty')
      empty.append(el('p', '', this.searchQuery ? '没有匹配的课程，试试其他关键词。' : '这一天还没有课程，留一点时间给自己。'))
      empty.appendChild(this.createAddButton(this.selectedDay, 0, true))
      list.replaceChildren(empty)
    } else {
      list.replaceChildren(...courses.map((item) => this.createCourseButton(item, item.day, item.timeIndex, true)))
    }
  }

  renderStats() {
    let count = 0
    let minutes = 0
    const counts = []
    for (let day = 1; day <= 7; day += 1) {
      const courses = getCoursesForDay(this.courses, day, this.timeSlots, this.selectedWeek, this.weekInfo.hasCalendar)
      counts.push(courses.length)
      count += courses.length
      minutes += courses.reduce((total, item) => total + item.time.endMinutes - item.time.startMinutes, 0)
    }
    document.getElementById('statCourses').replaceChildren(document.createTextNode(`${count} `), el('small', '', '节'))
    document.getElementById('statHours').replaceChildren(document.createTextNode(`${(minutes / 60).toFixed(minutes % 60 ? 1 : 0)} `), el('small', '', '小时'))
    const max = Math.max(...counts)
    document.getElementById('statBusiest').textContent = max ? WEEKDAY_NAMES[counts.indexOf(max) + 1] : '—'
    document.getElementById('statFree').replaceChildren(document.createTextNode(`${counts.filter((value) => value === 0).length} `), el('small', '', '天'))
  }

  renderOrphans() {
    const panel = document.getElementById('orphanPanel')
    const orphans = Object.entries(this.courses).filter(([key]) => !this.timeSlots[Number(key.split('-')[1])])
    panel.replaceChildren()
    panel.hidden = !orphans.length
    if (!orphans.length) return
    panel.appendChild(el('strong', '', `${orphans.length} 节课程因时间设置变化暂未排入课表`))
    panel.appendChild(el('span', '', '这些数据已保留。请调整节次设置，或在课程编辑中重新安排。'))
    const list = el('ul')
    orphans.forEach(([key, course]) => {
      const item = el('li')
      const button = el('button', 'text-button', `${course.name}（${key.replace('-', ' 星期 ')}）`)
      button.type = 'button'
      button.addEventListener('click', () => this.openOrphan(key))
      item.appendChild(button)
      list.appendChild(item)
    })
    panel.appendChild(list)
  }

  startClock() {
    const tick = () => {
      const now = new Date()
      document.getElementById('currentTime').textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`
      this.renderStatus()
      if (now.getMinutes() !== this.lastStatusMinute) {
        this.lastStatusMinute = now.getMinutes()
        if (localDateString(now) !== this.todayKey) {
          this.todayKey = localDateString(now)
          this.weekInfo = getWeekInfo(this.settings, now)
          this.selectedDay = now.getDay() || 7
          this.selectedWeek = this.weekInfo.currentWeek
          this.updateSettingsDisplay()
          this.renderSchedule()
        }
      }
    }
    tick()
    this.clockInterval = setInterval(tick, 1000)
  }

  renderStatus() {
    const now = new Date()
    this.weekInfo = getWeekInfo(this.settings, now)
    const status = getTimeStatus(this.settings, this.timeSlots, now)
    const current = this.weekInfo.isVacation ? null : getCurrentCourse(this.settings, this.courses, this.timeSlots, now)
    const currentKicker = document.getElementById('currentKicker')
    const currentTitle = document.getElementById('currentTitle')
    const currentMeta = document.getElementById('currentMeta')
    if (current) {
      currentKicker.textContent = current.slot.type === 'evening' ? '正在晚自习' : '正在上课'
      currentTitle.textContent = current.course.name
      currentMeta.textContent = `${current.slot.start}–${current.slot.end} · ${[current.course.teacher, current.course.location].filter(Boolean).join(' · ') || '专注当下'}`
    } else {
      currentKicker.textContent = this.weekInfo.isVacation ? '假期模式' : '实时状态'
      currentTitle.textContent = status.label
      currentMeta.textContent = status.description
    }
    const endMinutes = current ? current.slot.endMinutes : status.endMinutes
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(endMinutes / 60), endMinutes % 60)
    document.getElementById('countdownLabel').textContent = current ? '距离下课' : status.type === 'before' ? '距离上课' : '距离下一阶段'
    document.getElementById('countdown').textContent = formatCountdown(end, now)

    const next = this.weekInfo.isVacation ? null : getNextCourse(this.settings, this.courses, this.timeSlots, now)
    const nextKicker = document.getElementById('nextKicker')
    const nextTitle = document.getElementById('nextTitle')
    const nextMeta = document.getElementById('nextMeta')
    const nextDay = document.getElementById('nextDay')
    if (next) {
      nextKicker.textContent = next.dayOffset === 0 ? '今天 · 即将开始' : next.dayOffset === 1 ? '明天 · 即将开始' : `第 ${next.week} 周 · 即将开始`
      nextTitle.textContent = next.course.name
      nextMeta.textContent = `${WEEKDAY_NAMES[next.day]} ${pad(next.start.getHours())}:${pad(next.start.getMinutes())} · ${[next.course.teacher, next.course.location].filter(Boolean).join(' · ') || '暂无更多信息'}`
      nextDay.replaceChildren(document.createTextNode(`周${WEEKDAY_SHORT[next.day % 7]}`), el('br'), document.createTextNode(`${next.start.getMonth() + 1}/${next.start.getDate()}`))
    } else {
      nextKicker.textContent = '接下来'
      nextTitle.textContent = this.weekInfo.isVacation ? '假期中' : '暂无课程'
      nextMeta.textContent = this.weekInfo.isVacation ? '新学期开始后会自动更新' : '添加课程后，这里会显示下一节安排'
      nextDay.textContent = '—'
    }
  }

  findNextAvailableSlot(day) {
    return this.timeSlots.find((slot) => !this.courses[`${day}-${slot.index}`])?.index ?? null
  }

  openCourse(day = this.selectedDay, timeIndex, orphanKey) {
    if (!this.timeSlots.length) {
      this.toast('当前没有可用节次，请先在时间设置中生成节次', 'error')
      return
    }
    let targetIndex = timeIndex
    if (!orphanKey && targetIndex === undefined) targetIndex = this.findNextAvailableSlot(day)
    if (targetIndex === null || targetIndex === undefined) {
      this.toast(`${WEEKDAY_NAMES[day]}的节次已满，请编辑现有课程或先删除一门课`, 'error')
      return
    }
    const form = document.getElementById('courseForm')
    form.reset()
    showAlert(document.getElementById('courseConflict'), '')
    const existingKey = orphanKey || `${day}-${targetIndex}`
    const isExisting = Boolean(this.courses[existingKey])
    document.getElementById('courseKey').value = isExisting ? existingKey : ''
    document.getElementById('courseDay').value = day
    this.updateCourseTimeOptions()
    document.getElementById('courseTime').value = this.timeSlots[targetIndex] ? targetIndex : this.timeSlots[0].index
    document.getElementById('deleteCourseButton').hidden = !isExisting
    document.getElementById('courseModalTitle').textContent = isExisting ? '编辑课程' : '添加课程'
    document.getElementById('courseModalKicker').textContent = isExisting ? 'EDIT COURSE' : 'NEW COURSE'
    document.getElementById('courseSubmitLabel').textContent = isExisting ? '保存修改' : '保存课程'
    const course = isExisting ? this.courses[existingKey] : null
    if (course) {
      document.getElementById('courseName').value = course.name
      document.getElementById('courseTeacher').value = course.teacher || ''
      document.getElementById('courseLocation').value = course.location || ''
      document.getElementById('courseDescription').value = course.description || ''
      document.getElementById('courseWeekMode').value = course.weekMode || 'all'
      const color = course.color || COURSE_COLORS[0]
      const radio = [...document.querySelectorAll('input[name="courseColor"]')].find((input) => input.value === color)
      if (radio) radio.checked = true
      document.getElementById('courseCustomTime').checked = Boolean(course.customStartTime && course.customEndTime)
      document.getElementById('courseCustomStart').value = course.customStartTime || ''
      document.getElementById('courseCustomEnd').value = course.customEndTime || ''
    }
    this.updateCustomTimeFields()
    bootstrap.Modal.getOrCreateInstance(document.getElementById('courseModal')).show()
  }

  updateCustomTimeFields() {
    const enabled = document.getElementById('courseCustomTime').checked
    const fields = document.getElementById('customTimeFields')
    const startInput = document.getElementById('courseCustomStart')
    const endInput = document.getElementById('courseCustomEnd')
    fields.hidden = !enabled
    startInput.required = enabled
    endInput.required = enabled
    const slot = this.timeSlots[Number(document.getElementById('courseTime').value)]
    if (enabled && slot) {
      if (!startInput.value) startInput.value = slot.start
      if (!endInput.value) endInput.value = slot.end
    }
    document.getElementById('customTimeHint').textContent = slot
      ? `默认节次为 ${slot.start}–${slot.end}。自定义后，实时状态、冲突检测和日历导出都会使用新时间。`
      : '当前没有可用节次，请先在时间设置中生成节次。'
    if (!enabled) showAlert(document.getElementById('courseConflict'), '')
  }

  openOrphan(key) {
    const [day, timeIndex] = key.split('-').map(Number)
    this.openCourse(day, this.timeSlots[0]?.index || 0, key)
  }

  updateCourseConflict() {
    const name = document.getElementById('courseName').value.trim()
    if (!name) return showAlert(document.getElementById('courseConflict'), '')
    const custom = document.getElementById('courseCustomTime').checked
    const conflicts = detectConflict(this.settings, {
      day: Number(document.getElementById('courseDay').value),
      timeIndex: Number(document.getElementById('courseTime').value),
      weekMode: document.getElementById('courseWeekMode').value,
      ...(custom ? {
        customStartTime: document.getElementById('courseCustomStart').value,
        customEndTime: document.getElementById('courseCustomEnd').value,
      } : {}),
    }, this.courses, document.getElementById('courseKey').value)
    showAlert(document.getElementById('courseConflict'), conflicts.length ? `时间与「${conflicts.map((item) => item.course.name).join('、')}」重叠，保存时将再次确认。` : '')
  }

  saveCourse() {
    const form = document.getElementById('courseForm')
    if (!form.reportValidity()) return
    const key = document.getElementById('courseKey').value
    const day = Number(document.getElementById('courseDay').value)
    const timeIndex = Number(document.getElementById('courseTime').value)
    const name = document.getElementById('courseName').value.trim()
    if (!name) return
    const course = {
      name,
      teacher: document.getElementById('courseTeacher').value.trim(),
      location: document.getElementById('courseLocation').value.trim(),
      description: document.getElementById('courseDescription').value.trim(),
      color: document.querySelector('input[name="courseColor"]:checked')?.value || COURSE_COLORS[0],
      weekMode: document.getElementById('courseWeekMode').value,
    }
    if (document.getElementById('courseCustomTime').checked) {
      course.customStartTime = document.getElementById('courseCustomStart').value
      course.customEndTime = document.getElementById('courseCustomEnd').value
      const timeError = validateCourseTime(course)
      if (timeError) return showAlert(document.getElementById('courseConflict'), timeError)
    }
    const presetId = document.getElementById('coursePreset').value
    if (presetId) course.presetId = presetId
    const targetKey = `${day}-${timeIndex}`
    const replacing = !key && Boolean(this.courses[targetKey])
    if (replacing && !confirm(`${this.timeSlots[timeIndex].label}已有「${this.courses[targetKey].name}」，保存将覆盖它。确定替换吗？`)) return
    const conflicts = detectConflict(this.settings, { day, timeIndex, ...course }, this.courses, key || (replacing ? targetKey : ''))
    if (conflicts.length && !confirm(`该时间与「${conflicts.map((item) => item.course.name).join('、')}」重叠，仍要保存吗？`)) return
    const courses = structuredClone(this.courses)
    if (key) delete courses[key]
    courses[targetKey] = course
    if (this.commitState({ ...this.snapshot(), courses }, key ? '课程已更新' : '课程已添加')) {
      bootstrap.Modal.getInstance(document.getElementById('courseModal'))?.hide()
    }
  }

  deleteCurrentCourse() {
    const key = document.getElementById('courseKey').value
    if (!key || !confirm(`确定删除「${this.courses[key]?.name || '这门课程'}」吗？`)) return
    const courses = structuredClone(this.courses)
    delete courses[key]
    if (this.commitState({ ...this.snapshot(), courses }, '课程已删除')) bootstrap.Modal.getInstance(document.getElementById('courseModal'))?.hide()
  }

  updatePresetCourseSelect() {
    const select = document.getElementById('coursePreset')
    select.replaceChildren(el('option', '', '手动填写'))
    this.presetCourses.forEach((preset) => {
      const option = el('option', '', `${preset.name}${preset.teacher ? ` · ${preset.teacher}` : ''}`)
      option.value = preset.id
      select.appendChild(option)
    })
  }

  fillCourseFromPreset(id) {
    const preset = this.presetCourses.find((item) => String(item.id) === String(id))
    if (!preset) return
    document.getElementById('courseName').value = preset.name
    document.getElementById('courseTeacher').value = preset.teacher || ''
    document.getElementById('courseLocation').value = preset.location || ''
    document.getElementById('courseDescription').value = preset.description || ''
    const radio = [...document.querySelectorAll('input[name="courseColor"]')].find((input) => input.value === preset.color)
    if (radio) radio.checked = true
  }

  openSettings() {
    const settings = this.settings
    const values = {
      semesterStartDate: settings.semesterStartDate || '', totalWeeks: settings.totalWeeks,
      startTime: settings.startTime, endTime: settings.endTime, duration: settings.classDuration,
      breakTime: settings.breakDuration, maxClasses: settings.maxClasses,
      lunchStart: settings.lunchStartTime, lunchEnd: settings.lunchEndTime,
      dinnerStartTime: settings.dinnerStartTime, dinnerEndTime: settings.dinnerEndTime,
      eveningStudyStartTime: settings.eveningStudyStartTime, eveningStudyEndTime: settings.eveningStudyEndTime,
      maxEveningClasses: settings.maxEveningClasses, eveningStudyDuration: settings.eveningStudyDuration,
      eveningStudyBreak: settings.eveningStudyBreak,
    }
    Object.entries(values).forEach(([id, value]) => { document.getElementById(id).value = value })
    showAlert(document.getElementById('settingsError'), '')
    this.renderGlobalTimeEditor(settings.customTimeSlots || {})
    this.renderTimePreview()
    bootstrap.Modal.getOrCreateInstance(document.getElementById('settingsModal')).show()
  }

  readBaseSettingsForm() {
    return normalizeSettings({
      semesterStartDate: document.getElementById('semesterStartDate').value,
      totalWeeks: Number(document.getElementById('totalWeeks').value),
      startTime: document.getElementById('startTime').value,
      endTime: document.getElementById('endTime').value,
      classDuration: Number(document.getElementById('duration').value),
      breakDuration: Number(document.getElementById('breakTime').value),
      maxClasses: Number(document.getElementById('maxClasses').value),
      lunchStartTime: document.getElementById('lunchStart').value,
      lunchEndTime: document.getElementById('lunchEnd').value,
      dinnerStartTime: document.getElementById('dinnerStartTime').value,
      dinnerEndTime: document.getElementById('dinnerEndTime').value,
      eveningStudyStartTime: document.getElementById('eveningStudyStartTime').value,
      eveningStudyEndTime: document.getElementById('eveningStudyEndTime').value,
      eveningStudyDuration: Number(document.getElementById('eveningStudyDuration').value),
      eveningStudyBreak: Number(document.getElementById('eveningStudyBreak').value),
      maxEveningClasses: Number(document.getElementById('maxEveningClasses').value),
    })
  }

  readGlobalTimeSlots() {
    const overrides = {}
    document.querySelectorAll('#globalTimeSlots .global-time-row').forEach((row) => {
      if (!row.querySelector('.global-time-toggle input').checked) return
      overrides[row.dataset.index] = {
        startTime: row.querySelector('[data-time-start]').value,
        endTime: row.querySelector('[data-time-end]').value,
      }
    })
    return overrides
  }

  readSettingsForm() {
    return { ...this.readBaseSettingsForm(), customTimeSlots: this.readGlobalTimeSlots() }
  }

  renderGlobalTimeEditor(overrides = {}) {
    const container = document.getElementById('globalTimeSlots')
    const standardSlots = generateTimeSlots(this.readBaseSettingsForm(), false)
    const indices = [...new Set([...standardSlots.map((slot) => String(slot.index)), ...Object.keys(overrides)])]
      .sort((a, b) => Number(a) - Number(b))
    container.replaceChildren(...indices.map((index) => {
      const slot = standardSlots[Number(index)]
      const override = overrides[index]
      const row = el('div', 'global-time-row')
      row.dataset.index = index
      const label = el('div', 'global-time-label')
      label.append(el('strong', '', slot?.label || `第${Number(index) + 1}节`), el('span', '', slot ? `默认 ${slot.start}–${slot.end}` : '当前设置中不存在'))
      const inputs = el('div', 'global-time-inputs')
      const start = el('input')
      start.type = 'time'
      start.dataset.timeStart = ''
      start.value = override?.startTime || slot?.start || ''
      start.setAttribute('aria-label', `${slot?.label || `第${Number(index) + 1}节`}全局上课时间`)
      const end = el('input')
      end.type = 'time'
      end.dataset.timeEnd = ''
      end.value = override?.endTime || slot?.end || ''
      end.setAttribute('aria-label', `${slot?.label || `第${Number(index) + 1}节`}全局下课时间`)
      const toggle = el('label', 'global-time-toggle')
      const checkbox = el('input')
      checkbox.type = 'checkbox'
      checkbox.checked = Boolean(override)
      toggle.append(checkbox, document.createTextNode('自定义'))
      start.disabled = !checkbox.checked
      end.disabled = !checkbox.checked
      checkbox.addEventListener('change', () => {
        start.disabled = !checkbox.checked
        end.disabled = !checkbox.checked
      })
      inputs.append(start, el('i', '', '至'), end)
      row.append(label, inputs, toggle)
      return row
    }))
    if (!indices.length) container.appendChild(el('div', 'library-empty', '当前设置未生成节次'))
  }

  renderTimePreview() {
    const preview = document.getElementById('timeSlotPreview')
    const slots = generateTimeSlots(this.readSettingsForm())
    preview.replaceChildren(...slots.map((slot) => el('span', 'slot-chip', `${slot.label} ${slot.start}–${slot.end}`)))
    if (!slots.length) preview.appendChild(el('span', 'slot-chip', '当前设置未生成节次'))
  }

  saveSettings() {
    const settings = this.readSettingsForm()
    const errors = validateSettings(settings)
    if (errors.length) return showAlert(document.getElementById('settingsError'), errors.join('；'))
    const orphans = Object.keys(this.courses).filter((key) => !generateTimeSlots(settings)[Number(key.split('-')[1])]).length
    const success = this.commitState({ ...this.snapshot(), settings }, '时间设置已保存')
    if (success) {
      bootstrap.Modal.getInstance(document.getElementById('settingsModal'))?.hide()
      if (orphans) this.toast(`设置已保存，${orphans} 节超出范围的课程已保留在“暂未排入课表”列表中`)
    }
  }

  updateSettingsDisplay() {
    const now = new Date()
    document.getElementById('todayLabel').textContent = WEEKDAY_NAMES[now.getDay() || 7]
    document.getElementById('todayDate').textContent = `${now.getFullYear()} / ${pad(now.getMonth() + 1)} / ${pad(now.getDate())}`
    document.getElementById('weekLabel').textContent = this.weekInfo.hasCalendar ? `第 ${this.weekInfo.calendarWeek} 周` : '学期日历未设置'
  }

  openLibrary() {
    this.resetPresetForm()
    this.renderLibrary('')
    document.getElementById('librarySearch').value = ''
    bootstrap.Modal.getOrCreateInstance(document.getElementById('libraryModal')).show()
  }

  renderLibrary(query = '') {
    const list = document.getElementById('libraryList')
    const keyword = query.trim().toLocaleLowerCase()
    const items = this.presetCourses.filter((item) => `${item.name} ${item.teacher} ${item.location}`.toLocaleLowerCase().includes(keyword))
    document.getElementById('libraryCount').textContent = this.presetCourses.length
    list.replaceChildren()
    if (!items.length) {
      list.appendChild(el('div', 'library-empty', keyword ? '没有匹配的预选课程' : '课程库还是空的，先在右侧添加一门常用课程。'))
      return
    }
    items.forEach((preset) => {
      const row = el('div', 'library-item')
      const swatch = el('span', 'library-swatch')
      swatch.style.setProperty('--swatch', preset.color)
      const info = el('span', 'library-info')
      info.append(el('strong', '', preset.name), el('span', '', [preset.teacher, preset.location].filter(Boolean).join(' · ') || '暂无教师与地点'))
      const actions = el('span', 'library-item-actions')
      const edit = el('button')
      edit.type = 'button'
      edit.title = '编辑'
      edit.setAttribute('aria-label', `编辑${preset.name}`)
      edit.appendChild(icon('edit'))
      edit.addEventListener('click', () => this.editPreset(preset))
      const remove = el('button')
      remove.type = 'button'
      remove.title = '删除'
      remove.setAttribute('aria-label', `删除${preset.name}`)
      remove.appendChild(icon('close'))
      remove.addEventListener('click', () => this.deletePreset(preset))
      actions.append(edit, remove)
      row.append(swatch, info, actions)
      list.appendChild(row)
    })
  }

  resetPresetForm() {
    document.getElementById('presetForm').reset()
    document.getElementById('presetId').value = ''
    document.getElementById('presetFormTitle').textContent = '添加预选课程'
    document.getElementById('presetSubmitLabel').textContent = '保存课程'
    document.getElementById('cancelPresetEdit').hidden = true
  }

  editPreset(preset) {
    document.getElementById('presetId').value = preset.id
    document.getElementById('presetName').value = preset.name
    document.getElementById('presetTeacher').value = preset.teacher || ''
    document.getElementById('presetLocation').value = preset.location || ''
    document.getElementById('presetDescription').value = preset.description || ''
    document.getElementById('presetColor').value = preset.color || COURSE_COLORS[0]
    document.getElementById('presetFormTitle').textContent = '编辑预选课程'
    document.getElementById('presetSubmitLabel').textContent = '保存修改'
    document.getElementById('cancelPresetEdit').hidden = false
  }

  savePreset() {
    const id = document.getElementById('presetId').value
    const name = document.getElementById('presetName').value.trim()
    if (!name) return
    const presets = structuredClone(this.presetCourses)
    const data = {
      name,
      teacher: document.getElementById('presetTeacher').value.trim(),
      location: document.getElementById('presetLocation').value.trim(),
      description: document.getElementById('presetDescription').value.trim(),
      color: document.getElementById('presetColor').value || COURSE_COLORS[presets.length % COURSE_COLORS.length],
    }
    if (id) {
      const index = presets.findIndex((item) => String(item.id) === String(id))
      if (index >= 0) presets[index] = { ...presets[index], ...data }
    } else {
      presets.push({ id: globalThis.crypto?.randomUUID?.() || `preset-${Date.now()}`, ...data })
    }
    if (this.commitState({ ...this.snapshot(), presetCourses: presets }, id ? '预选课程已更新' : '预选课程已添加')) this.resetPresetForm()
  }

  deletePreset(preset) {
    const bound = Object.values(this.courses).filter((course) => String(course.presetId) === String(preset.id)).length
    if (!confirm(`确定删除预选课程「${preset.name}」吗？${bound ? `已有 ${bound} 节课程会保留当前内容并解除绑定。` : ''}`)) return
    const courses = structuredClone(this.courses)
    Object.values(courses).forEach((course) => { if (String(course.presetId) === String(preset.id)) delete course.presetId })
    const presetCourses = this.presetCourses.filter((item) => String(item.id) !== String(preset.id))
    if (this.commitState({ ...this.snapshot(), courses, presetCourses }, '预选课程已删除')) this.resetPresetForm()
  }

  openImport() {
    this.pendingImport = null
    document.getElementById('importTextarea').value = ''
    showAlert(document.getElementById('importError'), '')
    bootstrap.Modal.getOrCreateInstance(document.getElementById('importModal')).show()
  }

  async pasteImport() {
    try {
      document.getElementById('importTextarea').value = await navigator.clipboard.readText()
      showAlert(document.getElementById('importError'), '')
    } catch (error) {
      showAlert(document.getElementById('importError'), '读取剪贴板失败，请手动粘贴到文本框')
    }
  }

  async parseContent(content) {
    const trimmed = String(content || '').trim()
    if (!trimmed) throw new Error('请先选择文件或粘贴配置内容')
    const config = trimmed.startsWith('{') ? JSON.parse(trimmed) : JSON.parse(await this.decompressString(trimmed))
    return normalizeConfig(config)
  }

  async importFromTextarea() {
    try {
      const config = await this.parseContent(document.getElementById('importTextarea').value)
      this.pendingImport = config
      const count = Object.keys(config.courses).length
      if (!confirm(`配置校验通过：${count} 节课程、${config.presetCourses.length} 门预选课程。导入将覆盖当前课表，是否继续？`)) return
      this.downloadBackup(true)
      if (this.commitState(config, '课表导入成功')) {
        this.selectedWeek = getWeekInfo(this.settings).currentWeek
        this.renderAll()
        bootstrap.Modal.getInstance(document.getElementById('importModal'))?.hide()
      }
    } catch (error) {
      showAlert(document.getElementById('importError'), `导入失败：${error.message}`)
    }
  }

  async checkUrlConfig() {
    const params = new URLSearchParams(location.search)
    const compressed = params.get('c')
    const legacy = params.get('config')
    if (!compressed && !legacy) return
    try {
      const content = compressed || decodeURIComponent(legacy)
      const config = await this.parseContent(content)
      if (!confirm(`检测到分享课表（${Object.keys(config.courses).length} 节课程），是否加载并覆盖当前数据？`)) return
      this.downloadBackup(true)
      if (this.commitState(config, '分享课表已加载')) {
        this.selectedWeek = getWeekInfo(this.settings).currentWeek
        this.renderAll()
        const url = new URL(location.href)
        url.searchParams.delete('c')
        url.searchParams.delete('config')
        history.replaceState({}, '', url)
      }
    } catch (error) {
      this.toast(`分享链接解析失败：${error.message}`, 'error')
    }
  }

  openExport() {
    document.getElementById('exportTextarea').value = ''
    document.getElementById('shareLinkTextarea').value = ''
    showAlert(document.getElementById('exportNotice'), '')
    bootstrap.Modal.getOrCreateInstance(document.getElementById('exportModal')).show()
  }

  configPayload() {
    return { s: this.settings, c: this.courses, p: this.presetCourses }
  }

  download(content, filename, type = 'application/json') {
    const blob = new Blob([content], { type })
    const url = URL.createObjectURL(blob)
    const link = el('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  downloadBackup(silent = false) {
    this.download(JSON.stringify(this.configPayload(), null, 2), `schedule-backup-${localDateString()}.json`)
    if (!silent) this.toast('JSON 备份已生成')
  }

  async copyText(text) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch (error) {
      const textarea = el('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const copied = document.execCommand('copy')
      textarea.remove()
      return copied
    }
  }

  async copyCompressed() {
    try {
      const compressed = await this.compressString(JSON.stringify(this.configPayload()))
      document.getElementById('exportTextarea').value = compressed
      showAlert(document.getElementById('exportNotice'), await this.copyText(compressed) ? '压缩配置已复制，可粘贴给其他人导入。' : '配置已生成，请手动复制文本框内容。')
    } catch (error) {
      showAlert(document.getElementById('exportNotice'), `生成失败：${error.message}`)
    }
  }

  async copyShareLink() {
    try {
      const compressed = await this.compressString(JSON.stringify(this.configPayload()))
      const url = new URL(location.href)
      url.search = ''
      url.hash = ''
      url.searchParams.set('c', compressed)
      const link = url.toString()
      document.getElementById('shareLinkTextarea').value = link
      if (link.length > 7000) {
        showAlert(document.getElementById('exportNotice'), `链接长度 ${link.length}，部分聊天软件可能截断。建议下载 JSON 文件分享。`)
        return
      }
      showAlert(document.getElementById('exportNotice'), await this.copyText(link) ? '分享链接已复制。打开链接的人确认后即可导入。' : '链接已生成，请手动复制文本框内容。')
    } catch (error) {
      showAlert(document.getElementById('exportNotice'), `生成失败：${error.message}`)
    }
  }

  exportIcs() {
    try {
      const ics = buildIcs(this.settings, this.courses)
      this.download(ics, `smart-schedule-${localDateString()}.ics`, 'text/calendar;charset=utf-8')
      this.toast('日历文件已生成，可导入系统日历')
    } catch (error) {
      this.toast(error.message, 'error')
      this.openSettings()
    }
  }

  async compressString(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  async decompressString(value) {
    let base64 = value.replace(/-/g, '+').replace(/_/g, '/')
    while (base64.length % 4) base64 += '='
    const binary = atob(base64)
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).text()
  }

  toast(message, type = 'success') {
    const region = document.getElementById('toastRegion')
    const toast = el('div', `toast${type === 'error' ? ' error' : ''}`)
    toast.setAttribute('role', type === 'error' ? 'alert' : 'status')
    toast.append(icon(type === 'error' ? 'close' : 'check'), el('span', '', message))
    region.appendChild(toast)
    setTimeout(() => toast.remove(), 4800)
  }
}

const scheduleManager = new ScheduleManager()
window.scheduleManager = scheduleManager
