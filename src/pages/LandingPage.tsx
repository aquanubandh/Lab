import { useNavigate } from 'react-router-dom'
import { useState } from 'react'
import {
  Zap, BarChart3, Smartphone, Globe,
  ArrowRight, CheckCircle, ChevronRight, BookOpen,
  ChevronDown, Droplets, ScanLine, FileText, Cpu, Camera
} from 'lucide-react'
import Header from '../components/Header'
import { useSEO } from '../hooks/useSEO'

interface LandingPageProps {
  dark: boolean
  setDark: (v: boolean) => void
}

/* ── Static data ─────────────────────────────────────────────── */

const plFeatures = [
  {
    icon: <Droplets size={22} />,
    title: 'Photo-Based PL Count',
    desc: 'Photograph your white counting tray or basin under normal lighting. The AI identifies and counts every visible post-larva in the frame automatically.',
    color: 'from-cyan-500 to-blue-500',
    bg: 'bg-cyan-50 dark:bg-cyan-950/30',
    border: 'border-cyan-100 dark:border-cyan-800/40',
  },
  {
    icon: <Zap size={22} />,
    title: 'Fast In-Browser Inference',
    desc: 'Powered by YOLOv26s running via ONNX Runtime WebAssembly directly on your device — no server round-trips and full offline capability after caching.',
    color: 'from-blue-500 to-indigo-500',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    border: 'border-blue-100 dark:border-blue-800/40',
  },
  {
    icon: <Globe size={22} />,
    title: 'Built for the Hatchery',
    desc: 'No special rig required. Optimised for standard hatchery and farm-gate tray inspections in bright, humid field environments.',
    color: 'from-emerald-500 to-teal-500',
    bg: 'bg-emerald-50 dark:bg-emerald-950/30',
    border: 'border-emerald-100 dark:border-emerald-800/40',
  },
  {
    icon: <BarChart3 size={22} />,
    title: 'Bounding-Box Verification',
    desc: 'Every counted larva is highlighted with a clean bounding box on the output frame so hatchery technicians and farmers can visually audit the count.',
    color: 'from-cyan-500 to-teal-500',
    bg: 'bg-cyan-50 dark:bg-cyan-950/30',
    border: 'border-cyan-100 dark:border-cyan-800/40',
  },
  {
    icon: <Smartphone size={22} />,
    title: 'Works on Any Smartphone',
    desc: 'Designed mobile-first. Capture a clear top-down photo with your phone camera and get counts immediately — no external hardware or subscription.',
    color: 'from-blue-500 to-cyan-500',
    bg: 'bg-blue-50 dark:bg-blue-950/30',
    border: 'border-blue-100 dark:border-blue-800/40',
  },
  {
    icon: <FileText size={22} />,
    title: 'Instant PDF Count Reports',
    desc: 'Export and share a timestamped PDF report containing the annotated tray photo, total PL count in frame, and inference details in one tap.',
    color: 'from-teal-500 to-emerald-500',
    bg: 'bg-teal-50 dark:bg-teal-950/30',
    border: 'border-teal-100 dark:border-teal-800/40',
  },
]

const plStats = [
  { value: '95%+', label: 'Counting Accuracy' },
  { value: '1024px', label: 'Inference Resolution' },
  { value: 'PL10+', label: 'Supported Stages' },
  { value: '100%', label: 'In-Browser Privacy' },
]

const workflowSteps = [
  {
    icon: <Camera size={22} />,
    step: '01',
    title: 'Capture Tray Sample',
    desc: 'Place PL10 or above larvae in a clean white tray with shallow water and take a clear, top-down close-up photo.',
  },
  {
    icon: <Cpu size={22} />,
    step: '02',
    title: 'Run YOLOv26s Count',
    desc: 'Our in-browser AI scans the tray photo locally using WebAssembly and marks every detected post-larva with a bounding box.',
  },
  {
    icon: <FileText size={22} />,
    step: '03',
    title: 'Verify & Share PDF',
    desc: 'Review the annotated frame count and export a ready-to-share PDF report for hatchery dispatch or pond stocking records.',
  },
]

const faqs = [
  {
    q: 'How accurate is the Aquanubandh AI PL Counter?',
    a: 'Our YOLOv26s model achieves 95%+ counting accuracy on clear, well-lit tray photos of post-larvae at stage PL10 and above. Using a high-contrast white basin with minimal water glare and avoiding overlapping debris ensures the best results.',
  },
  {
    q: 'Which Post-Larvae stages are supported?',
    a: 'The counter is calibrated for PL10 and above (such as PL10, PL12, and PL15), where individual larvae have sufficient body length and pigment definition for reliable smartphone camera capture.',
  },
  {
    q: 'Does the PL Counter work offline in the hatchery or at the pond?',
    a: 'Yes. Once the AI model is downloaded on your first visit, it is cached directly in your browser using the Cache API. Subsequent PL counts run 100% locally on your device without uploading photos to any server.',
  },
  {
    q: 'Can I export or share the PL count results?',
    a: 'Yes. After running a count, click the "Share PDF" button in the header to generate a formatted PDF report with the annotated bounding-box tray image, total PL count in frame, timestamp, and processing time.',
  },
]

/* ── FAQ Accordion ───────────────────────────────────────────── */
function FAQ() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="space-y-3">
      {faqs.map((faq, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden"
        >
          <button
            onClick={() => setOpen(open === i ? null : i)}
            className="w-full flex items-start justify-between gap-4 px-5 py-4 text-left"
          >
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug pr-2">
              {faq.q}
            </span>
            <ChevronDown
              size={18}
              className={`flex-shrink-0 text-slate-400 transition-transform duration-300 mt-0.5 ${open === i ? 'rotate-180' : ''}`}
            />
          </button>
          {open === i && (
            <div className="px-5 pb-4 animate-fade-in">
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{faq.a}</p>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

/* ── Page ────────────────────────────────────────────────────── */
export default function LandingPage({ dark, setDark }: LandingPageProps) {
  const navigate = useNavigate()

  useSEO({
    title: 'Aquanubandh Lab — AI Shrimp Post-Larvae (PL) Counter',
    description: 'High-speed AI post-larvae (PL) counting for shrimp hatcheries and farms. Accurately count shrimp larvae from a single tray photo directly in your browser.'
  })

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col page-enter">
      <Header dark={dark} setDark={setDark} />

      <main>
        {/* ══ HERO ══ */}
        <section className="gradient-hero text-white relative overflow-hidden min-h-[calc(100dvh-64px)] flex items-center">
          <div className="absolute top-0 right-0 w-96 h-96 bg-white/5 rounded-full -translate-y-1/2 translate-x-1/3 blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 w-72 h-72 bg-cyan-400/10 rounded-full translate-y-1/2 -translate-x-1/4 blur-3xl pointer-events-none" />

          <div className="w-full max-w-4xl mx-auto px-4 py-16 text-center relative z-10">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/20 text-cyan-200 text-xs font-semibold mb-6">
              <Droplets size={14} />
              In-Browser YOLOv26s Post-Larvae Counter
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold leading-tight mb-4 tracking-tight">
              Instant Shrimp PL Counting,{' '}
              <span className="italic text-cyan-300">Powered by AI.</span>
            </h1>

            <p className="text-lg sm:text-xl text-blue-100 max-w-2xl mx-auto mb-8 leading-relaxed">
              Photograph a Post-Larvae sample tray and get an accurate, bounding-box verified larvae count directly on your phone.{' '}
              <span className="text-white font-semibold">No hardware. No cost.</span>
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={() => navigate('/pl-counter')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl font-bold text-base
                           bg-white text-blue-700 hover:bg-blue-50 shadow-lg hover:shadow-xl
                           transition-all duration-200 active:scale-95"
              >
                <ScanLine size={18} />
                Launch PL Counter
                <ArrowRight size={16} />
              </button>
              <a
                href="#how-it-works"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-4 rounded-2xl font-semibold text-base
                           border border-white/30 text-white hover:bg-white/10
                           transition-all duration-200"
              >
                How It Works
              </a>
            </div>
          </div>
        </section>

        {/* ══ HOW IT WORKS & STATS ══ */}
        <section id="how-it-works" className="bg-white dark:bg-slate-900 py-14 px-4 border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-4xl mx-auto space-y-12">
            <div className="text-center">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-2">
                How the AI PL Counter Works
              </h2>
              <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
                Three simple steps from a hatchery tray photo to a verified post-larvae count report
              </p>
            </div>

            {/* 3-Step Workflow */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {workflowSteps.map((item) => (
                <div
                  key={item.step}
                  className="relative p-6 rounded-3xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white flex items-center justify-center shadow-sm">
                      {item.icon}
                    </div>
                    <span className="text-xs font-extrabold tracking-widest text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50 px-2.5 py-1 rounded-full border border-cyan-200/60 dark:border-cyan-800/50">
                      STEP {item.step}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* PL Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {plStats.map((s) => (
                <div key={s.label} className="text-center bg-cyan-50 dark:bg-cyan-950/30 rounded-2xl py-5 border border-cyan-100 dark:border-cyan-800/40">
                  <div className="text-2xl font-extrabold text-cyan-600 dark:text-cyan-400">{s.value}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-medium">{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ══ PL COUNTER FEATURES & SEO SECTION ══ */}
        <section id="pl-counter" className="bg-slate-50 dark:bg-slate-950 py-14 px-4">
          <div className="max-w-4xl mx-auto space-y-10">
            {/* Section header */}
            <div className="text-center">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-2">
                AI Post-Larvae Counting Features
              </h2>
              <p className="text-slate-500 dark:text-slate-400 max-w-xl mx-auto">
                Built for shrimp hatcheries and farmers to replace tedious manual tray counting with instant visual verification.
              </p>
            </div>

            {/* PL Features */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {plFeatures.map((f) => (
                <div key={f.title} className={`p-5 rounded-2xl border ${f.bg} ${f.border} hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200`}>
                  <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${f.color} text-white flex items-center justify-center mb-3 shadow-sm`}>
                    {f.icon}
                  </div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5">{f.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>

            {/* PL SEO paragraph */}
            <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-base font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                <BookOpen size={16} className="text-cyan-500" />
                Why Accurate Post-Larvae (PL) Counting Matters
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                <strong className="text-slate-700 dark:text-slate-300">Post-Larvae (PL) counting</strong> is one of the most foundational steps in shrimp aquaculture. Accurate stocking density directly governs dissolved oxygen demand, feed conversion ratio (FCR), growth uniformity, and survival rates in grow-out ponds. Traditional manual counting from sample basins is slow, prone to human fatigue, and keeps larvae out of aerated water for extended periods.
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Aquanubandh's PL Counter uses <strong className="text-slate-700 dark:text-slate-300">YOLOv26s</strong> — a lightweight object detection model trained on shrimp post-larvae tray imagery — to detect and count individual larvae (PL10 and above) directly inside your browser via WebAssembly. Farmers and hatchery operators can visually inspect every bounding box and export a PDF count report for transparent seed transactions.
              </p>
            </div>

            <div className="text-center">
              <button
                onClick={() => navigate('/pl-counter')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-2xl font-bold text-sm text-white bg-gradient-to-r from-cyan-500 to-emerald-500 shadow-lg hover:opacity-90 transition-all duration-200 active:scale-95"
              >
                <Droplets size={16} />
                Open PL Counter
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </section>

        {/* ══ FAQ - SEO RICH ══ */}
        <section className="bg-white dark:bg-slate-900 py-14 px-4">
          <div className="max-w-3xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mb-2">
                Answers to Common Questions
              </h2>
              <p className="text-slate-500 dark:text-slate-400">
                Everything shrimp farmers and hatcheries ask about AI PL counting
              </p>
            </div>
            <FAQ />
          </div>
        </section>

        {/* ══ CTA ══ */}
        <section className="gradient-hero py-16 px-4 text-white text-center relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/20 pointer-events-none" />
          <div className="max-w-2xl mx-auto relative z-10 space-y-5">
            <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight">
              Count Your Next PL Batch in Seconds
            </h2>
            <p className="text-blue-100 text-lg">
              Free to use. No sign-up. Runs entirely in your smartphone browser.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                onClick={() => navigate('/pl-counter')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-2xl font-bold text-sm
                           bg-white text-blue-700 hover:bg-blue-50 shadow-xl
                           transition-all duration-200 active:scale-95"
              >
                <Droplets size={16} />
                Launch PL Counter
                <ArrowRight size={15} />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 pt-2">
              {['No hardware required', 'Works offline after first load', 'Instant PDF export'].map((item) => (
                <div key={item} className="flex items-center gap-1.5 text-sm text-blue-100">
                  <CheckCircle size={14} className="text-emerald-400" />
                  {item}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ══ FOOTER ══ */}
      <footer className="bg-slate-900 dark:bg-slate-950 text-slate-400 py-8 px-4">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Aquanubandh" className="w-7 h-7 rounded-lg" />
            <span className="text-white font-bold text-sm">Aquanubandh</span>
          </div>
          <p className="text-xs text-center">
            © {new Date().getFullYear()} Aquanubandh. AI PL Counter for informational use only.
            Verify counts with certified hatchery protocols before stocking.
          </p>
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/pl-counter')}
              className="text-sm text-cyan-400 hover:text-cyan-300 transition-colors font-medium"
            >
              PL Counter -&gt;
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
