export type Category = 'all' | 'android' | 'kernel' | 'tools'

export interface Project {
  name: string
  description: string
  category: Exclude<Category, 'all'>
  language: string
  tags: string[]
  url: string
  year: string
  motif: 'kernel' | 'android' | 'orbit' | 'terminal' | 'bluetooth' | 'grid'
  accent: string
}

export const projects: Project[] = [
  {
    name: 'android_kernel_mt6765_bf61',
    description: '面向 ALPS MT6765 平台的 Android 内核工程，持续探索设备适配与底层系统。',
    category: 'kernel',
    language: 'C',
    tags: ['Android', 'Kernel', 'MT6765'],
    url: 'https://github.com/zhuzhuzihan/android_kernel_mt6765_bf61',
    year: '2026',
    motif: 'kernel',
    accent: '#d7ff3f',
  },
  {
    name: 'FakeGApps',
    description: '为 MicroG 打造的签名伪造 Xposed 模块，让 Google 服务在更自由的环境中运行。',
    category: 'android',
    language: 'Java',
    tags: ['Xposed', 'MicroG', 'Android'],
    url: 'https://github.com/zhuzhuzihan/FakeGApps',
    year: '2026',
    motif: 'android',
    accent: '#a8c7ff',
  },
  {
    name: 'ARTEX',
    description: 'AI 自主渗透测试系统，将智能体工作流与安全研究工具链连接起来。',
    category: 'tools',
    language: 'Go',
    tags: ['AI Agent', 'Go', 'Security'],
    url: 'https://github.com/zhuzhuzihan/ARTEX',
    year: '2026',
    motif: 'terminal',
    accent: '#ff8a65',
  },
  {
    name: 'udp-broadcast-relay-redux-rust',
    description: '使用 Rust 重写的 UDP 广播中继工具，支持中英双语，实现跨网络广播转发。',
    category: 'tools',
    language: 'Rust',
    tags: ['Rust', 'Network', 'CLI'],
    url: 'https://github.com/zhuzhuzihan/udp-broadcast-relay-redux-rust',
    year: '2026',
    motif: 'orbit',
    accent: '#c7b7ff',
  },
  {
    name: 'brtusb',
    description: '通过逆向分析实现的 BARROT BRTLink 蓝牙 5.4 USB 适配器 Linux 驱动。',
    category: 'kernel',
    language: 'C',
    tags: ['Linux', 'Driver', 'Bluetooth'],
    url: 'https://github.com/zhuzhuzihan/brtusb',
    year: '2026',
    motif: 'bluetooth',
    accent: '#7de2d1',
  },
  {
    name: 'android_device_famue_bf61',
    description: 'Famue BF61 的 TWRP 12.1 设备树，集成 GitHub Actions 自动化构建流程。',
    category: 'android',
    language: 'Shell',
    tags: ['TWRP', 'Recovery', 'CI/CD'],
    url: 'https://github.com/zhuzhuzihan/android_device_famue_bf61',
    year: '2026',
    motif: 'grid',
    accent: '#ffd166',
  },
]

export const filters: { id: Category; label: string }[] = [
  { id: 'all', label: '全部项目' },
  { id: 'android', label: 'Android' },
  { id: 'kernel', label: '内核 / 驱动' },
  { id: 'tools', label: '工具与实验' },
]

export const webTools = [
  { name: '智能课程表', description: '支持单双周、实时状态、课程库、备份分享与日历导出的每周课程管理工具。', href: './kcb/', label: 'SMART SCHEDULE', icon: 'calendar' },
  { name: '在线骰子', description: '简单有趣的随机骰子工具，为游戏和决定增加一点运气。', href: './dice/', label: 'DICE SIMULATOR', icon: 'dice' },
  { name: '3D 魔方', description: '支持旋转操作的 3D 魔方模拟器，随时来上一局。', href: './cuber/', label: 'RUBIK’S CUBE', icon: 'cube' },
]

export const skillGroups = [
  { title: 'Systems', items: ['Linux Kernel', 'Android System', 'Device Drivers', 'Recovery'] },
  { title: 'Languages', items: ['C / C++', 'Kotlin / Java', 'Go', 'Rust', 'TypeScript'] },
  { title: 'Craft', items: ['Open Source', 'Reverse Engineering', 'Automation', 'Network'] },
]
