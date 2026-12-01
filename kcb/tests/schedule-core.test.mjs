import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_SETTINGS, addDays, buildIcs, courseMatchesWeek, detectConflict,
  formatCountdown, generateTimeSlots, getNextCourse, getTimeStatus,
  getWeekInfo, getCurrentCourse, normalizeConfig, startOfWeek, validateSettings,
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

test('周起点与日期加减保持本地时间', () => {
  const monday = startOfWeek(new Date(2026, 8, 9))
  assert.equal(monday.getDay(), 1)
  assert.equal(monday.getDate(), 7)
  assert.equal(addDays(monday, 7).getDate(), 14)
})
