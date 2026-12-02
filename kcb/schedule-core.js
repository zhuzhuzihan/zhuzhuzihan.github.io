export const DEFAULT_SETTINGS = Object.freeze({
  startTime: '08:00',
  endTime: '17:00',
  classDuration: 45,
  breakDuration: 10,
  lunchStartTime: '12:00',
  lunchEndTime: '13:30',
  maxClasses: 8,
  dinnerStartTime: '17:30',
  dinnerEndTime: '18:30',
  eveningStudyStartTime: '19:00',
  eveningStudyEndTime: '21:00',
  eveningStudyDuration: 45,
  eveningStudyBreak: 10,
  maxEveningClasses: 3,
  semesterStartDate: '',
  totalWeeks: 20,
  customTimeSlots: {},
})

export const COURSE_COLORS = ['#b9d45b', '#e6ad67', '#8ab6c9', '#b49ad6', '#dc8f82', '#75aa91', '#d2b35f', '#8798d1']
export const WEEKDAY_NAMES = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
export const WEEKDAY_SHORT = ['日', '一', '二', '三', '四', '五', '六']

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const timePattern = /^([01]\d|2[0-3]):([0-5]\d)$/
const datePattern = /^\d{4}-\d{2}-\d{2}$/

export function timeToMinutes(value) {
  if (typeof value !== 'string') return null
  const match = value.match(timePattern)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

export function minutesToTime(value) {
  const minutes = Math.max(0, Math.min(1439, Math.round(value)))
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

export function isValidDateString(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
}

export function normalizeSettings(input = {}) {
  const source = isObject(input) ? input : {}
  const settings = { ...DEFAULT_SETTINGS }
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (source[key] !== undefined && source[key] !== null) settings[key] = source[key]
  }
  settings.customTimeSlots = isObject(settings.customTimeSlots) ? { ...settings.customTimeSlots } : {}
  return settings
}

export function validateSettings(input = {}) {
  const settings = normalizeSettings(input)
  const errors = []
  const ranges = [
    ['startTime', '上课时间'], ['endTime', '下课时间'],
    ['lunchStartTime', '午休开始'], ['lunchEndTime', '午休结束'],
    ['dinnerStartTime', '晚饭开始'], ['dinnerEndTime', '晚饭结束'],
    ['eveningStudyStartTime', '晚自习开始'], ['eveningStudyEndTime', '晚自习结束'],
  ]
  for (const [key, label] of ranges) {
    if (timeToMinutes(settings[key]) === null) errors.push(`${label}格式不正确`)
  }
  const start = timeToMinutes(settings.startTime)
  const end = timeToMinutes(settings.endTime)
  if (start !== null && end !== null && end <= start) errors.push('下课时间必须晚于上课时间')
  for (const [startKey, endKey, label] of [
    ['lunchStartTime', 'lunchEndTime', '午休'],
    ['dinnerStartTime', 'dinnerEndTime', '晚饭'],
    ['eveningStudyStartTime', 'eveningStudyEndTime', '晚自习'],
  ]) {
    const a = timeToMinutes(settings[startKey])
    const b = timeToMinutes(settings[endKey])
    if (a !== null && b !== null && b <= a) errors.push(`${label}结束时间必须晚于开始时间`)
  }
  const numbers = [
    ['classDuration', '每节课时长', 1, 240],
    ['breakDuration', '课间休息', 0, 120],
    ['maxClasses', '每日最大节数', 1, 20],
    ['eveningStudyDuration', '晚自习每节时长', 1, 240],
    ['eveningStudyBreak', '晚自习课间休息', 0, 120],
    ['maxEveningClasses', '晚自习最大节数', 1, 10],
    ['totalWeeks', '总周数', 1, 30],
  ]
  for (const [key, label, min, max] of numbers) {
    const value = Number(settings[key])
    if (!Number.isInteger(value) || value < min || value > max) errors.push(`${label}需为 ${min}–${max} 的整数`)
  }
  if (settings.semesterStartDate && !isValidDateString(settings.semesterStartDate)) errors.push('开学日期格式不正确')
  const standardSlots = generateTimeSlots(settings, false)
  for (const [index, value] of Object.entries(settings.customTimeSlots)) {
    const slotIndex = Number(index)
    if (!Number.isInteger(slotIndex) || !standardSlots[slotIndex]) {
      errors.push(Number.isInteger(slotIndex) ? `第${slotIndex + 1}节不存在，请取消对应全局自定义` : '全局自定义节次编号无效')
      continue
    }
    if (!isObject(value) || timeToMinutes(value.startTime) === null || timeToMinutes(value.endTime) === null) {
      errors.push(`第${index + 1}节全局自定义时间格式不正确`)
      continue
    }
    if (timeToMinutes(value.endTime) <= timeToMinutes(value.startTime)) errors.push(`第${index + 1}节全局下课时间必须晚于上课时间`)
  }
  const effectiveSlots = generateTimeSlots(settings)
  for (let first = 0; first < effectiveSlots.length; first += 1) {
    for (let second = first + 1; second < effectiveSlots.length; second += 1) {
      const a = effectiveSlots[first]
      const b = effectiveSlots[second]
      if (a.startMinutes < b.endMinutes && a.endMinutes > b.startMinutes) errors.push(`${a.label}与${b.label}的全局时间重叠`)
    }
  }
  return errors
}

export function generateTimeSlots(input = {}, applyCustomTimes = true) {
  const settings = normalizeSettings(input)
  const start = timeToMinutes(settings.startTime) ?? 480
  const end = timeToMinutes(settings.endTime) ?? 1020
  const duration = Math.max(1, Number(settings.classDuration) || 45)
  const rest = Math.max(0, Number(settings.breakDuration) || 0)
  const maxClasses = Math.max(1, Number(settings.maxClasses) || 8)
  const pauses = [
    [timeToMinutes(settings.lunchStartTime), timeToMinutes(settings.lunchEndTime)],
    [timeToMinutes(settings.dinnerStartTime), timeToMinutes(settings.dinnerEndTime)],
  ].filter(([a, b]) => a !== null && b !== null && b > a)
  const slots = []

  let current = start
  let count = 0
  while (current + duration <= end && count < maxClasses) {
    const slotEnd = current + duration
    const pause = pauses.find(([pauseStart, pauseEnd]) => current < pauseEnd && slotEnd > pauseStart)
    if (pause) {
      current = Math.max(current, pause[1])
      continue
    }
    slots.push({
      index: slots.length,
      startMinutes: current,
      endMinutes: slotEnd,
      start: minutesToTime(current),
      end: minutesToTime(slotEnd),
      type: 'day',
      label: `第${slots.length + 1}节`,
    })
    current = slotEnd + rest
    count += 1
  }

  const eveningStart = timeToMinutes(settings.eveningStudyStartTime) ?? 1140
  const eveningEnd = timeToMinutes(settings.eveningStudyEndTime) ?? 1260
  const eveningDuration = Math.max(1, Number(settings.eveningStudyDuration) || 45)
  const eveningRest = Math.max(0, Number(settings.eveningStudyBreak) || 0)
  const maxEvening = Math.max(1, Number(settings.maxEveningClasses) || 3)
  current = eveningStart
  let eveningCount = 0
  while (current + eveningDuration <= eveningEnd && eveningCount < maxEvening) {
    slots.push({
      index: slots.length,
      startMinutes: current,
      endMinutes: current + eveningDuration,
      start: minutesToTime(current),
      end: minutesToTime(current + eveningDuration),
      type: 'evening',
      label: `晚${eveningCount + 1}`,
    })
    current += eveningDuration + eveningRest
    eveningCount += 1
  }
  if (applyCustomTimes && isObject(settings.customTimeSlots)) {
    for (const slot of slots) {
      const override = settings.customTimeSlots[slot.index]
      const customStart = timeToMinutes(override?.startTime)
      const customEnd = timeToMinutes(override?.endTime)
      if (customStart === null || customEnd === null || customEnd <= customStart) continue
      slot.standardStart = slot.start
      slot.standardEnd = slot.end
      slot.standardStartMinutes = slot.startMinutes
      slot.standardEndMinutes = slot.endMinutes
      slot.startMinutes = customStart
      slot.endMinutes = customEnd
      slot.start = override.startTime
      slot.end = override.endTime
      slot.isGlobalCustom = true
    }
  }
  return slots
}

export function localDateString(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function dateFromString(value) {
  if (!isValidDateString(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(date, amount) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  result.setDate(result.getDate() + amount)
  return result
}

export function startOfWeek(date = new Date()) {
  const day = date.getDay() || 7
  return addDays(date, 1 - day)
}

export function getWeekInfo(settings = DEFAULT_SETTINGS, date = new Date()) {
  const normalized = normalizeSettings(settings)
  const semesterStart = dateFromString(normalized.semesterStartDate)
  const totalWeeks = Math.max(1, Math.min(30, Number(normalized.totalWeeks) || 20))
  const weekStart = startOfWeek(date)
  const weekEnd = addDays(weekStart, 6)
  if (!semesterStart) {
    return { currentWeek: 1, calendarWeek: 1, totalWeeks, weekStart, weekEnd, hasCalendar: false, isVacation: false }
  }
  const firstMonday = startOfWeek(semesterStart)
  const calendarWeek = Math.floor((startOfWeek(date) - firstMonday) / (7 * 86400000)) + 1
  return {
    currentWeek: Math.max(1, Math.min(totalWeeks, calendarWeek)),
    calendarWeek,
    totalWeeks,
    weekStart,
    weekEnd,
    hasCalendar: true,
    isVacation: calendarWeek < 1 || calendarWeek > totalWeeks,
  }
}

export function normalizeWeekMode(value) {
  return value === 'odd' || value === 'even' ? value : 'all'
}

export function courseMatchesWeek(course, week, hasCalendar = true) {
  if (!hasCalendar || !Number.isInteger(week) || week < 1) return true
  const mode = normalizeWeekMode(course?.weekMode)
  return mode === 'all' || (mode === 'odd' && week % 2 === 1) || (mode === 'even' && week % 2 === 0)
}

export function weekModesOverlap(a, b, hasCalendar = true) {
  if (!hasCalendar) return true
  const first = normalizeWeekMode(a)
  const second = normalizeWeekMode(b)
  return first === 'all' || second === 'all' || first === second
}

export function getEffectiveCourseTime(course, slot) {
  if (!slot) return null
  const customStart = timeToMinutes(course?.customStartTime)
  const customEnd = timeToMinutes(course?.customEndTime)
  if (customStart !== null && customEnd !== null && customEnd > customStart) {
    return {
      ...slot,
      startMinutes: customStart,
      endMinutes: customEnd,
      start: course.customStartTime,
      end: course.customEndTime,
      isCustom: true,
      standardStart: slot.start,
      standardEnd: slot.end,
    }
  }
  return { ...slot, isCustom: false, standardStart: slot.start, standardEnd: slot.end }
}

export function validateCourseTime(course) {
  const start = timeToMinutes(course?.customStartTime)
  const end = timeToMinutes(course?.customEndTime)
  if (start === null || end === null) return '请填写完整的自定义上课和下课时间'
  if (end <= start) return '自定义下课时间必须晚于上课时间'
  return ''
}

export function getCoursesForDay(courses, day, slots, week, hasCalendar = true, query = '') {
  const keyword = String(query || '').trim().toLocaleLowerCase()
  return slots.flatMap((slot) => {
    const course = courses[`${day}-${slot.index}`]
    if (!course || !courseMatchesWeek(course, week, hasCalendar)) return []
    const haystack = `${course.name || ''} ${course.teacher || ''} ${course.location || ''} ${course.description || ''}`.toLocaleLowerCase()
    return keyword && !haystack.includes(keyword) ? [] : [{ ...course, slot, time: getEffectiveCourseTime(course, slot), key: `${day}-${slot.index}`, day, timeIndex: slot.index }]
  })
}

export function detectConflict(settings, candidate, courses = {}, ignoreKey = '') {
  const slots = generateTimeSlots(settings)
  const standardSlot = slots[candidate.timeIndex]
  if (!standardSlot || !candidate.day) return []
  const candidateTime = getEffectiveCourseTime(candidate, standardSlot)
  return Object.entries(courses).flatMap(([otherKey, other]) => {
    if (otherKey === ignoreKey) return []
    const [otherDay, otherIndex] = otherKey.split('-').map(Number)
    const otherStandardSlot = slots[otherIndex]
    if (otherDay !== Number(candidate.day) || !otherStandardSlot || !other) return []
    if (!weekModesOverlap(candidate.weekMode, other.weekMode)) return []
    const otherTime = getEffectiveCourseTime(other, otherStandardSlot)
    return candidateTime.startMinutes < otherTime.endMinutes && candidateTime.endMinutes > otherTime.startMinutes
      ? [{ key: otherKey, course: other, slot: otherTime }]
      : []
  })
}

export function getCurrentCourse(settings, courses, slots, date = new Date()) {
  const info = getWeekInfo(settings, date)
  const day = date.getDay() || 7
  const minutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60
  const matches = slots.flatMap((standardSlot) => {
    const course = courses[`${day}-${standardSlot.index}`]
    if (!course || !courseMatchesWeek(course, info.currentWeek, info.hasCalendar)) return []
    const time = getEffectiveCourseTime(course, standardSlot)
    return minutes >= time.startMinutes && minutes < time.endMinutes ? [{ course, slot: time, standardSlot, day, week: info.currentWeek, date }] : []
  })
  return matches.sort((a, b) => a.slot.startMinutes - b.slot.startMinutes)[0] || null
}

export function getNextCourse(settings, courses, slots, from = new Date()) {
  const info = getWeekInfo(settings, from)
  const limit = info.hasCalendar ? Math.max(7, info.totalWeeks * 7) : 14
  for (let offset = 0; offset <= limit; offset += 1) {
    const date = addDays(from, offset)
    const day = date.getDay() || 7
    const dateInfo = info.hasCalendar ? getWeekInfo(settings, date) : info
    const week = dateInfo.currentWeek
    if (info.hasCalendar && dateInfo.isVacation) continue
    const candidates = slots.flatMap((standardSlot) => {
      const course = courses[`${day}-${standardSlot.index}`]
      if (!course || !courseMatchesWeek(course, week, info.hasCalendar)) return []
      const time = getEffectiveCourseTime(course, standardSlot)
      const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Math.floor(time.startMinutes / 60), time.startMinutes % 60)
      return start > from ? [{ course, slot: time, standardSlot, day, week, date, start, dayOffset: offset }] : []
    }).sort((a, b) => a.start - b.start)
    if (candidates.length) return candidates[0]
  }
  return null
}

export function getTimeStatus(settings, slots, date = new Date()) {
  const nowMinutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60
  const slot = slots.find((item) => nowMinutes >= item.startMinutes && nowMinutes < item.endMinutes)
  if (slot) return { type: 'class', label: slot.type === 'evening' ? '晚自习' : '上课时间', startMinutes: slot.startMinutes, endMinutes: slot.endMinutes, slot }
  const pauses = [
    ['lunchStartTime', 'lunchEndTime', '午休时间', '好好休息，补充能量'],
    ['dinnerStartTime', 'dinnerEndTime', '晚饭时间', '按时吃饭，放松一下'],
  ]
  for (const [startKey, endKey, label, description] of pauses) {
    const startMinutes = timeToMinutes(settings[startKey])
    const endMinutes = timeToMinutes(settings[endKey])
    if (startMinutes !== null && endMinutes !== null && nowMinutes >= startMinutes && nowMinutes < endMinutes) {
      return { type: startKey.startsWith('lunch') ? 'lunch' : 'dinner', label, description, startMinutes, endMinutes }
    }
  }
  for (let index = 0; index < slots.length - 1; index += 1) {
    const current = slots[index]
    const next = slots[index + 1]
    if (nowMinutes >= current.endMinutes && nowMinutes < next.startMinutes) {
      return { type: 'break', label: '课间休息', description: '整理笔记，准备下一节课', startMinutes: current.endMinutes, endMinutes: next.startMinutes }
    }
  }
  const evening = slots.filter((item) => item.type === 'evening')
  const day = slots.filter((item) => item.type === 'day')
  if (evening.length && nowMinutes >= evening[0].startMinutes && nowMinutes < evening[evening.length - 1].endMinutes) {
    return { type: 'evening', label: '晚自习', description: '专注学习，劳逸结合', startMinutes: evening[0].startMinutes, endMinutes: evening[evening.length - 1].endMinutes }
  }
  if (day.length && nowMinutes >= day[day.length - 1].endMinutes && nowMinutes < (evening[0]?.startMinutes ?? 1440)) {
    return { type: 'free', label: '放学时间', description: '今天的课程已经结束', startMinutes: day[day.length - 1].endMinutes, endMinutes: evening[0]?.startMinutes ?? 1440 }
  }
  const future = slots.find((item) => item.startMinutes > nowMinutes)
  if (future) return { type: 'before', label: '课前时光', description: `距离${future.label}还有一段时间`, startMinutes: nowMinutes, endMinutes: future.startMinutes }
  return { type: 'free', label: '课外时间', description: '今天没有更多课程安排', startMinutes: nowMinutes, endMinutes: 1440 }
}

export function formatCountdown(target, from = new Date()) {
  const seconds = Math.max(0, Math.ceil((target - from) / 1000))
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60].map((value) => String(value).padStart(2, '0')).join(':')
}

export function weekModeLabel(value) {
  return value === 'odd' ? '单周' : value === 'even' ? '双周' : '每周'
}

export function normalizeConfig(input = {}) {
  if (!isObject(input)) throw new Error('配置内容必须是 JSON 对象')
  const settings = input.s ?? input.settings
  const courses = input.c ?? input.courses
  const presets = input.p ?? input.presetCourses ?? []
  if (!isObject(settings) || !isObject(courses) || !Array.isArray(presets)) throw new Error('配置缺少 settings、courses 或 presetCourses 字段')
  const errors = validateSettings(settings)
  if (errors.length) throw new Error(errors[0])
  const safeCourses = {}
  for (const [key, value] of Object.entries(courses)) {
    if (!/^[1-7]-\d+$/.test(key) || !isObject(value) || typeof value.name !== 'string' || !value.name.trim()) continue
    const color = typeof value.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : COURSE_COLORS[0]
    const customStart = timeToMinutes(value.customStartTime)
    const customEnd = timeToMinutes(value.customEndTime)
    const hasCustomTime = customStart !== null && customEnd !== null && customEnd > customStart
    safeCourses[key] = {
      name: value.name.trim().slice(0, 100),
      teacher: String(value.teacher || '').slice(0, 100),
      location: String(value.location || '').slice(0, 100),
      description: String(value.description || '').slice(0, 500),
      color,
      weekMode: normalizeWeekMode(value.weekMode),
      ...(hasCustomTime ? { customStartTime: value.customStartTime, customEndTime: value.customEndTime } : {}),
      ...(value.presetId ? { presetId: value.presetId } : {}),
    }
  }
  const safePresets = presets.filter((item) => isObject(item) && typeof item.name === 'string' && item.name.trim()).map((item, index) => ({
    id: item.id ?? `preset-${Date.now()}-${index}`,
    name: item.name.trim().slice(0, 100),
    teacher: String(item.teacher || '').slice(0, 100),
    location: String(item.location || '').slice(0, 100),
    description: String(item.description || '').slice(0, 500),
    color: typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : COURSE_COLORS[index % COURSE_COLORS.length],
  }))
  return { settings: normalizeSettings(settings), courses: safeCourses, presetCourses: safePresets }
}

function escapeIcs(value) {
  return String(value || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function icsDate(date, minutes) {
  const hours = Math.floor(minutes / 60)
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T${String(hours).padStart(2, '0')}${String(minutes % 60).padStart(2, '0')}00`
}

function foldLine(line) {
  const chunks = []
  let rest = line
  while (rest.length > 70) {
    chunks.push(rest.slice(0, 70))
    rest = ` ${rest.slice(70)}`
  }
  chunks.push(rest)
  return chunks.join('\r\n')
}

export function buildIcs(settings, courses, now = new Date()) {
  const semesterStart = dateFromString(settings.semesterStartDate)
  if (!semesterStart) throw new Error('请先在时间设置中填写开学日期')
  const slots = generateTimeSlots(settings)
  const totalWeeks = Math.max(1, Math.min(30, Number(settings.totalWeeks) || 20))
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Smart Schedule//ZH', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:智能课程表']
  let index = 0
  for (let week = 1; week <= totalWeeks; week += 1) {
    const monday = addDays(startOfWeek(semesterStart), (week - 1) * 7)
    for (const [key, course] of Object.entries(courses)) {
      if (!courseMatchesWeek(course, week, true)) continue
      const [day, timeIndex] = key.split('-').map(Number)
      const standardSlot = slots[timeIndex]
      if (!standardSlot || !course) continue
      const slot = getEffectiveCourseTime(course, standardSlot)
      const date = addDays(monday, day - 1)
      const mode = normalizeWeekMode(course.weekMode)
      const count = mode === 'all' ? totalWeeks - week + 1 : Math.ceil((totalWeeks - week + 1) / 2)
      const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T000000`
      lines.push(
        'BEGIN:VEVENT',
        `UID:schedule-${key}-${week}-${index}@myweb.mczihan.link`,
        `DTSTAMP:${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}00`,
        `DTSTART:${icsDate(date, slot.startMinutes)}`,
        `DTEND:${icsDate(date, slot.endMinutes)}`,
        `SUMMARY:${escapeIcs(course.name)}`,
        `LOCATION:${escapeIcs(course.location)}`,
        `DESCRIPTION:${escapeIcs([course.teacher && `教师：${course.teacher}`, course.description, weekModeLabel(mode)].filter(Boolean).join('\n'))}`,
        `RRULE:FREQ=WEEKLY${mode === 'all' ? '' : ';INTERVAL=2'};COUNT=${count}`,
        'BEGIN:VALALRM', 'TRIGGER:-PT15M', 'ACTION:DISPLAY', `DESCRIPTION:${escapeIcs(course.name)}即将开始`, 'END:VALALARM',
        'END:VEVENT',
      )
      index += 1
    }
  }
  lines.push('END:VCALENDAR')
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}
