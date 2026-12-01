import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown, ArrowUpRight, Check, ChevronRight, Copy, Github, Menu,
  Moon, Sun, X, Cpu, Radio, Terminal, Sparkles, Circle, CalendarDays,
  Dices, Box, Mail, Heart,
} from 'lucide-react'
import { filters, projects, skillGroups, webTools, type Category, type Project } from './data'

function ProjectVisual({ project, large = false }: { project: Project; large?: boolean }) {
  return (
    <div className={`project-visual motif-${project.motif} ${large ? 'large' : ''}`} style={{ '--accent': project.accent } as React.CSSProperties} aria-hidden="true">
      <div className="visual-grid" />
      {project.motif === 'kernel' && <><div className="chip"><Cpu /><span>MT6765</span></div><div className="trace trace-one" /><div className="trace trace-two" /></>}
      {project.motif === 'android' && <><div className="android-mark"><span /><span /><i /></div><div className="orbit-ring" /></>}
      {project.motif === 'terminal' && <div className="mini-terminal"><div><i /><i /><i /></div><p><b>$</b> agent run --auto</p><p className="terminal-dim">› analyzing target<span className="cursor">_</span></p><p className="terminal-ok">✓ workflow complete</p></div>}
      {project.motif === 'orbit' && <><div className="orbit-ring r1" /><div className="orbit-ring r2" /><div className="orbit-core"><Radio /></div><span className="orbit-dot d1" /><span className="orbit-dot d2" /></>}
      {project.motif === 'bluetooth' && <><div className="bluetooth-rune">ᛒ</div><div className="signal s1" /><div className="signal s2" /><div className="signal s3" /></>}
      {project.motif === 'grid' && <><div className="recovery-grid">{Array.from({ length: 16 }).map((_, i) => <span key={i} />)}</div><div className="recovery-label">TWRP / 12.1</div></>}
      <span className="visual-index">{project.year} / OPEN SOURCE</span>
    </div>
  )
}

function Header({ theme, toggleTheme }: { theme: 'light' | 'dark'; toggleTheme: () => void }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : ''
    return () => { document.body.style.overflow = '' }
  }, [open])

  return (
    <header className={`site-header ${scrolled ? 'scrolled' : ''}`}>
      <a className="logo" href="#top" aria-label="返回首页">zihan<span>~</span></a>
      <nav className="desktop-nav" aria-label="主导航">
        <a href="#work">项目 <span>01</span></a>
        <a href="#about">关于 <span>02</span></a>
        <a href="#now">近况 <span>03</span></a>
      </nav>
      <div className="header-actions">
        <button className="icon-button theme-toggle" onClick={toggleTheme} aria-label={theme === 'light' ? '切换到深色模式' : '切换到浅色模式'}>
          {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
        </button>
        <a className="github-button" href="https://github.com/zhuzhuzihan" target="_blank" rel="noreferrer"><Github size={17} /> GitHub <ArrowUpRight size={15} /></a>
        <button className="icon-button menu-toggle" onClick={() => setOpen(!open)} aria-label={open ? '关闭菜单' : '打开菜单'} aria-expanded={open}>
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <div className={`mobile-nav ${open ? 'open' : ''}`}>
        {[['项目', '#work', '01'], ['关于', '#about', '02'], ['近况', '#now', '03']].map(([label, href, index]) => (
          <a key={href} href={href} onClick={() => setOpen(false)}><span>0{Number(index)}</span>{label}<ArrowUpRight /></a>
        ))}
        <a className="mobile-github" href="https://github.com/zhuzhuzihan" target="_blank" rel="noreferrer"><Github /> GitHub <ArrowUpRight /></a>
      </div>
    </header>
  )
}

function Hero() {
  return (
    <section className="hero section-shell" id="top">
      <div className="hero-copy">
        <div className="eyebrow reveal"><span className="status-dot" /> INDEPENDENT DEVELOPER · OPEN SOURCE</div>
        <h1 className="reveal delay-1">BUILD.<br />BREAK.<br /><span>REBUILD.</span></h1>
        <p className="hero-description reveal delay-2">你好，我是 zihan。一个喜欢拆解系统、打磨工具，<br className="desktop-break" />再把想法变成代码的开发者。</p>
        <div className="hero-actions reveal delay-3">
          <a className="primary-button" href="#work">探索项目 <ArrowDown size={17} /></a>
          <a className="text-button" href="#about">关于我 <ArrowUpRight size={17} /></a>
        </div>
      </div>
      <div className="hero-art reveal delay-2">
        <div className="art-topline"><span>ZIHAN / DEV ENV</span><span><i /> ONLINE</span></div>
        <div className="code-window">
          <div className="window-dots"><i /><i /><i /><span>~/life/main.ts</span></div>
          <div className="code-content">
            <p><em>const</em> developer = {'{'}</p>
            <p>&nbsp;&nbsp;name: <b>'zihan~'</b>,</p>
            <p>&nbsp;&nbsp;focus: [<b>'android'</b>, <b>'kernel'</b>, <b>'tools'</b>],</p>
            <p>&nbsp;&nbsp;mindset: <b>'stay curious'</b>,</p>
            <p>&nbsp;&nbsp;coffee: <span className="code-number">Infinity</span>,</p>
            <p>{'}'};</p>
            <p className="code-comment">// always a work in progress</p>
            <p className="code-last"><em>while</em> (alive) {'{'}</p>
            <p>&nbsp;&nbsp;learn(); build(); repeat();</p>
            <p>{'}'}<span className="cursor">▍</span></p>
          </div>
        </div>
        <div className="floating-note note-top"><Sparkles size={16} /><span>好奇心驱动</span></div>
        <div className="floating-note note-bottom"><Terminal size={16} /><span>make it work.</span></div>
        <div className="hero-stamp"><span>EST.</span><b>2020</b><span>KEEP BUILDING</span></div>
      </div>
      <div className="hero-footer"><span>SCROLL TO EXPLORE</span><ArrowDown size={15} /><span>BASED ON CURIOSITY</span></div>
    </section>
  )
}

function Work({ repos }: { repos: { name: string; stargazers_count: number }[] | null }) {
  const [active, setActive] = useState<Category>('all')
  const shown = active === 'all' ? projects : projects.filter(p => p.category === active)
  const stars = (name: string) => repos?.find(repo => repo.name === name)?.stargazers_count

  return (
    <section className="work section-shell" id="work">
      <div className="section-heading reveal">
        <div><span className="section-number">01 / SELECTED WORK</span><h2>把想法<br /><i>写进现实。</i></h2></div>
        <p>从内核驱动到开发者工具。<br />这里是我最近正在打磨的一些项目。</p>
      </div>
      <div className="work-toolbar reveal">
        <div className="filters" role="tablist" aria-label="项目分类">
          {filters.map(filter => <button key={filter.id} role="tab" aria-selected={active === filter.id} className={active === filter.id ? 'active' : ''} onClick={() => setActive(filter.id)}>{filter.label}<span>{filter.id === 'all' ? projects.length : projects.filter(p => p.category === filter.id).length}</span></button>)}
        </div>
        <a className="all-repos" href="https://github.com/zhuzhuzihan?tab=repositories" target="_blank" rel="noreferrer">全部仓库 <ArrowUpRight size={15} /></a>
      </div>
      <div className="project-grid">
        {shown.map((project, index) => (
          <a className={`project-card reveal ${active !== 'all' ? 'filtered' : ''}`} key={project.name} href={project.url} target="_blank" rel="noreferrer" style={{ transitionDelay: `${index * 55}ms` }}>
            <ProjectVisual project={project} />
            <div className="project-info">
              <div className="project-meta"><span><i style={{ background: project.accent }} />{project.language}</span><span>{project.year}</span></div>
              <h3>{project.name}<ArrowUpRight /></h3>
              <p>{project.description}</p>
              <div className="project-bottom"><div className="tags">{project.tags.map(tag => <span key={tag}>{tag}</span>)}</div>{stars(project.name) !== undefined && <span className="star-count">★ {stars(project.name)}</span>}</div>
            </div>
          </a>
        ))}
      </div>
    </section>
  )
}

function Playground() {
  const icons = { calendar: CalendarDays, dice: Dices, cube: Box }
  return (
    <section className="playground section-shell" aria-labelledby="playground-title">
      <div className="playground-heading reveal"><div><span className="section-number">SIDE QUESTS / WEB TOOLS</span><h2 id="playground-title">一些小工具，<i>一些小乐趣。</i></h2></div><span>KEEP PLAYING ↗</span></div>
      <div className="tools-grid">
        {webTools.map((tool, index) => {
          const Icon = icons[tool.icon as keyof typeof icons]
          return <a className="tool-card reveal" href={tool.href} key={tool.name} style={{ transitionDelay: `${index * 70}ms` }}><div className="tool-top"><span>{tool.label}</span><Icon /></div><h3>{tool.name}<ArrowUpRight /></h3><p>{tool.description}</p><span className="tool-action">打开工具 <ArrowUpRight size={14} /></span></a>
        })}
      </div>
    </section>
  )
}

function About() {
  return (
    <section className="about section-shell" id="about">
      <div className="about-left reveal">
        <span className="section-number">02 / ABOUT ME</span>
        <h2>不止于<br />使用工具。<br /><i>也创造工具。</i></h2>
        <div className="signature">zihan<span>~</span></div>
      </div>
      <div className="about-right">
        <p className="about-lead reveal">我对技术的好奇，始于想知道屏幕背后究竟发生了什么。</p>
        <p className="reveal delay-1">长期活跃在 Android 与 Linux 开源社区，关注内核、系统定制、逆向工程和自动化工具。比起停留在“能用”，我更享受弄清楚“为什么能用”，然后把它做得更好一点。</p>
        <div className="skills reveal delay-2">
          {skillGroups.map(group => <div className="skill-group" key={group.title}><h3>{group.title}</h3><div>{group.items.map(item => <span key={item}>{item}</span>)}</div></div>)}
        </div>
        <a className="inline-link reveal" href="https://github.com/zhuzhuzihan" target="_blank" rel="noreferrer">在 GitHub 上关注我 <ArrowUpRight size={17} /></a>
      </div>
    </section>
  )
}

function Now({ repos }: { repos: { name: string; pushed_at: string }[] | null }) {
  const recent = repos?.slice(0, 3) ?? []

  return (
    <section className="now section-shell" id="now">
      <div className="now-card reveal">
        <div className="now-heading"><span className="section-number">03 / NOW</span><span className="now-badge"><Circle size={8} fill="currentColor" /> 持续更新中</span></div>
        <h2>正在探索<span>_</span></h2>
        <div className="now-layout">
          <div className="now-copy"><p>让底层系统更可靠，<br />让日常工具更顺手。</p><div className="now-tags"><span>Android Kernel</span><span>Rust</span><span>AI Tooling</span><span>Open Source</span></div></div>
          <div className="activity-panel"><div className="activity-title"><Github size={16} /> RECENT ACTIVITY <span>{repos ? 'LIVE' : 'GITHUB'}</span></div>{recent.length ? recent.map(repo => <a key={repo.name} href={`https://github.com/zhuzhuzihan/${repo.name}`} target="_blank" rel="noreferrer"><span>{repo.name}<small>{new Date(repo.pushed_at).toLocaleDateString('zh-CN')}</small></span><ChevronRight size={16} /></a>) : projects.slice(0, 3).map(project => <a key={project.name} href={project.url} target="_blank" rel="noreferrer"><span>{project.name}<small>精选项目 · {project.year}</small></span><ChevronRight size={16} /></a>)}</div>
        </div>
      </div>
    </section>
  )
}

function DonateEmbed({ theme }: { theme: 'light' | 'dark' }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(420)

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const allowed = [window.location.origin, 'https://myweb.mczihan.link', 'https://zhuzhuzihan.github.io']
      if (!allowed.includes(event.origin) || event.data?.type !== 'donate-resize') return
      const next = Number(event.data.height)
      if (Number.isFinite(next)) setHeight(Math.min(1400, Math.max(260, next)))
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  return (
    <section className="donate-section" aria-labelledby="donate-title">
      <div className="donate-heading reveal"><div><span className="section-number"><Heart size={11} /> SUPPORT / DONATE</span><h2 id="donate-title">支持继续创造<span>_</span></h2></div><p>如果这些项目对你有帮助，<br />欢迎请开发者喝杯咖啡。</p></div>
      <div className="donate-frame reveal" style={{ height }}>
        <iframe
          ref={frameRef}
          src={`https://myweb.mczihan.link/donate/?embed=1&theme=${theme}&v=2`}
          title="支持开发者捐赠"
          loading="lazy"
          onLoad={() => frameRef.current?.contentWindow?.postMessage({ type: 'donate-request-height' }, '*')}
        />
      </div>
      <a className="donate-link" href="https://myweb.mczihan.link/donate/" target="_blank" rel="noreferrer">在新窗口打开捐赠页 <ArrowUpRight size={14} /></a>
    </section>
  )
}

function Footer({ theme }: { theme: 'light' | 'dark' }) {
  const [copied, setCopied] = useState(false)
  const copyName = async () => {
    try {
      await navigator.clipboard.writeText('zhuzhuzihan')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch { /* Clipboard access is optional. */ }
  }

  return (
    <footer className="site-footer section-shell">
      <div className="footer-cta reveal"><span className="section-number">HAVE AN IDEA?</span><h2>一起做点<br /><i>有意思的事。</i></h2><div className="footer-actions"><a href="mailto:zihan@mczihan.link" className="contact-button secondary"><Mail size={17} /> 发送邮件 <ArrowUpRight /></a><a href="https://github.com/zhuzhuzihan" target="_blank" rel="noreferrer" className="contact-button">来 GitHub 聊聊 <ArrowUpRight /></a></div></div>
      <DonateEmbed theme={theme} />
      <div className="footer-bottom"><a className="logo" href="#top">zihan<span>~</span></a><button className="copy-button" onClick={copyName} aria-live="polite">{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? '已复制' : '@zhuzhuzihan'}</button><p>© {new Date().getFullYear()} ZIHAN · BUILT WITH CURIOSITY</p><a href="#top" className="back-top">回到顶部 <ArrowUpRight size={14} /></a></div>
    </footer>
  )
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const stored = localStorage.getItem('zihan-theme')
    return stored === 'dark' || stored === 'light' ? stored : 'light'
  })
  const [repos, setRepos] = useState<{ name: string; stargazers_count: number; pushed_at: string }[] | null>(null)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('zihan-theme', theme)
  }, [theme])

  useEffect(() => {
    const controller = new AbortController()
    fetch('https://api.github.com/users/zhuzhuzihan/repos?per_page=100&sort=pushed', { signal: controller.signal })
      .then(response => response.ok ? response.json() : Promise.reject())
      .then(data => setRepos(data.map((repo: { name: string; stargazers_count: number; pushed_at: string }) => ({ name: repo.name, stargazers_count: repo.stargazers_count, pushed_at: repo.pushed_at }))))
      .catch(() => setRepos(null))
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.08, rootMargin: '0px 0px -30px' })
    const observe = () => document.querySelectorAll('.reveal:not(.visible)').forEach(el => observer.observe(el))
    observe()
    const timer = window.setTimeout(observe, 100)
    return () => { observer.disconnect(); window.clearTimeout(timer) }
  }, [])

  return (
    <>
      <Header theme={theme} toggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')} />
      <main><Hero /><Work repos={repos} /><Playground /><About /><Now repos={repos} /><Footer theme={theme} /></main>
    </>
  )
}
