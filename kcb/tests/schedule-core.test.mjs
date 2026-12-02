import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SETTINGS, addDays, buildIcs, courseMatchesWeek, detectConflict,
  formatCountdown, generateTimeSlots, getEffectiveCourseTime, getNextCourse, getTimeStatus,
  getWeekInfo, getCurrentCourse, normalizeConfig, normalizeSettings, startOfWeek, validateCourseTime, validateSettings,
} from '../schedule-core.js'

const baseCourse = { name: '高等数学', teacher: '张老师', location: 'A203', color: '#b9d45b', description: '' }
const settings = { ...DEFAULT_SETTINGS, semesterStartDate: '2026-09-07', totalWeeks: 20 }

test('旧配置补齐学期字段且课程兼容无 weekMode', () => {
  const result = normalizeConfig({ settings: { ...DEFAULT_SETTINGS }, courses: { '1-0': baseCourse }, presetCourses: [] })
  assert.equal(result.settings.semesterStartDate, '')
  assert.equal(result.settings.totalWeeks, 20)
  assert.equal(result.courses['1-0'].weekMode, 'all')
  assert.equal(result.courses['1-0'].name, '高等数学')
})

test('非法时间与周数会被校验', () => {
  const errors = validateSettings({ ...settings, startTime: '08:00', endTime: '07:00', totalWeeks: 99 })
  assert.ok(errors.some((message) => message.includes('上课时间')))
  assert.ok(errors.some((message) => message.includes('下课时间')))
  assert.ok(errors.some((message) => message.includes('总周数')))
})

test('白天节次跳过午休和晚饭且不无限循环', () => {
  const slots = generateTimeSlots({ ...settings, startTime: '08:00', endTime: '19:00', classDuration: 60, breakDuration: 0, lunchStartTime: '12:00', lunchEndTime: '13:00', dinnerStartTime: '17:00', dinnerEndTime: '18:00', maxClasses: 20 })
  for (const slot of slots.filter((item) => item.type === 'day')) {
    assert.ok(slot.endMinutes <= 12 * 60 || slot.startMinutes >= 13 * 60)
    assert.ok(slot.endMinutes <= 17 * 60 || slot.startMinutes >= 18 * 60)
  }
  assert.ok(slots.length > 0 && slots.length < 20)
})

test('晚自习节次独立生成并遵守最大节数', () => {
  const slots = generateTimeSlots({ ...settings, eveningStudyStartTime: '19:00', eveningStudyEndTime: '22:00', eveningStudyDuration: 60, eveningStudyBreak: 10, maxEveningClasses: 2 })
  const evening = slots.filter((slot) => slot.type === 'evening')
  assert.equal(evening.length, 2)
  assert.deepEqual(evening.map((slot) => slot.label), ['晚1', '晚2'])
})

test('周次按周一计算并处理假期边界', () => {
  assert.equal(getWeekInfo(settings, new Date(2026, 8, 7)).currentWeek, 1)
  assert.equal(getWeekInfo(settings, new Date(2026, 8, 14)).currentWeek, 2)
  assert.equal(getWeekInfo(settings, new Date(2026, 8, 6)).isVacation, true)
  assert.equal(getWeekInfo({ ...settings, totalWeeks: 2 }, new Date(2026, 8, 21)).isVacation, true)
})

test('未设置开学日期时单双周不隐藏课程', () => {
  assert.equal(getWeekInfo({ ...DEFAULT_SETTINGS }).hasCalendar, false)
  assert.equal(courseMatchesWeek({ weekMode: 'odd' }, 2, false), true)
  assert.equal(courseMatchesWeek({ weekMode: 'odd' }, 2, true), false)
  assert.equal(courseMatchesWeek({ weekMode: 'even' }, 2, true), true)
})

test('下一节课跨天查找', () => {
  const slots = generateTimeSlots(settings)
  const courses = { '2-0': { ...baseCourse, name: '大学英语' } }
  const next = getNextCourse(settings, courses, slots, new Date(2026, 8, 7, 18, 0))
  assert.equal(next.day, 2)
  assert.equal(next.dayOffset, 1)
  assert.equal(next.course.name, '大学英语')
})

test('下一节课遵循单双周', () => {
  const slots = generateTimeSlots(settings)
  const courses = { '1-0': { ...baseCourse, weekMode: 'even' } }
  const next = getNextCourse(settings, courses, slots, new Date(2026, 8, 7, 9, 0))
  assert.equal(next.week, 2)
  assert.equal(next.dayOffset, 7)
})

test('当前课程使用秒级边界', () => {
  const slots = generateTimeSlots(settings)
  const courses = { '1-0': baseCourse }
  assert.equal(getCurrentCourse(settings, courses, slots, new Date(2026, 8, 7, 8, 0, 0)).course.name, '高等数学')
  assert.equal(getCurrentCourse(settings, courses, slots, new Date(2026, 8, 7, 8, 45, 0)), null)
})

test('同格占用被检测且编辑原格不冲突', () => {
  const candidate = { day: 1, timeIndex: 0, weekMode: 'all' }
  const courses = { '1-0': baseCourse }
  assert.equal(detectConflict(settings, candidate, courses).length, 1)
  assert.equal(detectConflict(settings, candidate, courses, '1-0').length, 0)
  assert.equal(detectConflict(settings, { ...candidate, weekMode: 'odd' }, { '1-0': { ...baseCourse, weekMode: 'even' } }).length, 0)
})

test('午休和课间状态正确', () => {
  const slots = generateTimeSlots(settings)
  assert.equal(getTimeStatus(settings, slots, new Date(2026, 8, 7, 12, 15)).type, 'lunch')
  assert.equal(getTimeStatus(settings, slots, new Date(2026, 8, 7, 8, 50)).type, 'break')
})

test('倒计时向上取整且不会为负数', () => {
  const from = new Date(2026, 0, 1, 8, 0, 0)
  assert.equal(formatCountdown(new Date(2026, 0, 1, 8, 1, 1), from), '00:01:01')
  assert.equal(formatCountdown(new Date(2026, 0, 1, 7, 0, 0), from), '00:00:00')
})

test('ICS 导出包含单双周规则、提醒和转义', () => {
  const ics = buildIcs({ ...settings, totalWeeks: 4 }, { '1-0': { ...baseCourse, name: '数学, 基础; A', weekMode: 'even' } }, new Date(2026, 8, 1))
  assert.ok(ics.includes('BEGIN:VCALENDAR'))
  assert.ok(ics.includes('SUMMARY:数学\\, 基础\\; A'))
  assert.ok(ics.includes('RRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=2'))
  assert.ok(ics.includes('TRIGGER:-PT15M'))
})

test('损坏课程被过滤且预设 ID 保留', () => {
  const result = normalizeConfig({ s: settings, c: { '1-0': baseCourse, bad: { name: '无效' }, '2-0': { name: '' } }, p: [{ id: 'p1', name: '物理' }] })
  assert.deepEqual(Object.keys(result.courses), ['1-0'])
  assert.equal(result.presetCourses[0].id, 'p1')
})

test('自定义提前下课覆盖标准节次时间', () => {
  const slots = generateTimeSlots(settings)
  const course = { ...baseCourse, customStartTime: '08:00', customEndTime: '08:30' }
  const time = getEffectiveCourseTime(course, slots[0])
  assert.equal(time.isCustom, true)
  assert.equal(time.end, '08:30')
  assert.equal(getCurrentCourse(settings, { '1-0': course }, slots, new Date(2026, 8, 7, 8, 40)), null)
  assert.equal(getCurrentCourse(settings, { '1-0': course }, slots, new Date(2026, 8, 7, 8, 20)).slot.end, '08:30')
})

test('自定义时间可早于或晚于标准节次', () => {
  const slots = generateTimeSlots(settings)
  const course = { ...baseCourse, customStartTime: '07:30', customEndTime: '08:20' }
  assert.equal(getCurrentCourse(settings, { '1-0': course }, slots, new Date(2026, 8, 7, 7, 45)).course.name, '高等数学')
  assert.equal(getCurrentCourse(settings, { '1-0': course }, slots, new Date(2026, 8, 7, 8, 10)).slot.isCustom, true)
})

test('下一节课按自定义时间排序', () => {
  const slots = generateTimeSlots(settings)
  const courses = {
    '1-0': baseCourse,
    '1-1': { ...baseCourse, name: '提前课', customStartTime: '07:50', customEndTime: '08:30' },
  }
  const next = getNextCourse(settings, courses, slots, new Date(2026, 8, 7, 7, 45))
  assert.equal(next.course.name, '提前课')
  assert.equal(next.start.getHours(), 7)
  assert.equal(next.start.getMinutes(), 50)
})

test('自定义时间参与跨节次冲突检测', () => {
  const candidate = { day: 1, timeIndex: 0, weekMode: 'all', customStartTime: '08:30', customEndTime: '09:30' }
  const conflicts = detectConflict(settings, candidate, { '1-1': baseCourse })
  assert.equal(conflicts.length, 1)
  assert.equal(conflicts[0].slot.start, '08:55')
})

test('自定义时间校验与配置迁移', () => {
  assert.equal(validateCourseTime({ customStartTime: '09:00', customEndTime: '08:00' }), '自定义下课时间必须晚于上课时间')
  const result = normalizeConfig({ s: settings, c: {
    '1-0': { ...baseCourse, customStartTime: '08:00', customEndTime: '08:30' },
    '1-1': { ...baseCourse, customStartTime: '09:00', customEndTime: '08:00' },
  }, p: [] })
  assert.equal(result.courses['1-0'].customEndTime, '08:30')
  assert.equal(result.courses['1-1'].customEndTime, undefined)
})

test('ICS 使用自定义上下课时间', () => {
  const ics = buildIcs({ ...settings, totalWeeks: 1 }, { '1-0': { ...baseCourse, customStartTime: '07:30', customEndTime: '08:20' } }, new Date(2026, 8, 1))
  assert.ok(ics.includes('DTSTART:20260907T073000'))
  assert.ok(ics.includes('DTEND:20260907T082000'))
})

test('全局节次自定义应用到所有天且单课自定义优先', () => {
  const globalSettings = { ...settings, customTimeSlots: { 0: { startTime: '07:30', endTime: '08:20' } } }
  const slots = generateTimeSlots(globalSettings)
  assert.equal(slots[0].start, '07:30')
  assert.equal(slots[0].isGlobalCustom, true)
  assert.equal(getEffectiveCourseTime(baseCourse, slots[0]).start, '07:30')
  const course = { ...baseCourse, customStartTime: '08:00', customEndTime: '08:30' }
  assert.equal(getEffectiveCourseTime(course, slots[0]).start, '08:00')
  assert.equal(getEffectiveCourseTime(course, slots[0]).isCustom, true)
})

test('全局自定义校验节次存在、时间有效且不重叠', () => {
  assert.ok(validateSettings({ ...settings, customTimeSlots: { 99: { startTime: '08:00', endTime: '09:00' } } }).some((message) => message.includes('不存在')))
  assert.ok(validateSettings({ ...settings, customTimeSlots: { 0: { startTime: '09:00', endTime: '08:00' } } }).some((message) => message.includes('必须晚于')))
  assert.ok(validateSettings({ ...settings, customTimeSlots: { 0: { startTime: '08:30', endTime: '09:30' } } }).some((message) => message.includes('重叠')))
  assert.deepEqual(validateSettings({ ...settings, customTimeSlots: { 0: { startTime: '07:30', endTime: '08:20' } } }), [])
})

test('旧设置默认无全局自定义且 ICS 使用全局时间', () => {
  assert.deepEqual(normalizeSettings({}).customTimeSlots, {})
  const ics = buildIcs({ ...settings, totalWeeks: 1, customTimeSlots: { 0: { startTime: '07:30', endTime: '08:20' } } }, { '1-0': baseCourse }, new Date(2026, 8, 1))
  assert.ok(ics.includes('DTSTART:20260907T073000'))
  assert.ok(ics.includes('DTEND:20260907T082000'))
})

test('周起点与日期加减保持本地时间', () => {
  const monday = startOfWeek(new Date(2026, 8, 9))
  assert.equal(monday.getDay(), 1)
  assert.equal(monday.getDate(), 7)
  assert.equal(addDays(monday, 7).getDate(), 14)
})
