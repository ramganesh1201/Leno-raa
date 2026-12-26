import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  FileText,
  GraduationCap,
  Lock,
  Mail,
  MapPin,
  Phone,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { useAcademyCourses } from "@/hooks/useAcademy";
import { formatAcademyPrice } from "@/lib/academy";
import { businessConfig } from "@/config/business";
import { Reveal } from "@/components/immersive/Reveal";
import heroIntroImg from "@/assets/hero-intro.webp";
import allSoapsImg from "@/assets/all-soaps.webp";
import envHerbalImg from "@/assets/env-herbal.webp";
import envNourishImg from "@/assets/env-nourish.webp";

export const Route = createFileRoute("/soap-academy/")({
  head: () => ({
    meta: [
      { title: "Soap Academy — Leno-Raa" },
      {
        name: "description",
        content:
          "Learn the craft of handmade soap making with Leno-Raa. Choose the Complete Soap Making Video Course (₹2,500) or the Soap Making PDF Course (₹1,400).",
      },
      { property: "og:title", content: "Soap Academy — Leno-Raa" },
      {
        property: "og:description",
        content:
          "Structured handmade soap making education with private student dashboard access after verified enrollment.",
      },
    ],
  }),
  component: SoapAcademyPage,
});

const FAQ_ITEMS = [
  {
    q: "How do I get access after paying via UPI QR?",
    a: "After scanning the Leno-Raa UPI QR code and completing payment, upload your payment screenshot and enter your transaction / UTR reference ID. Once our team verifies your payment, your course access activates automatically inside My Learning in your account.",
  },
  {
    q: "Does purchasing one course unlock the other course?",
    a: "No. Each course is purchased and activated separately. Buying the Complete Soap Making Video Course unlocks only the video course, and buying the Soap Making PDF Course unlocks only the PDF course.",
  },
  {
    q: "Do I need an account before enrolling?",
    a: "Yes. Your enrollment, payment verification status, lesson progress, and private course materials are securely linked to your existing Leno-Raa account (email or Google login).",
  },
  {
    q: "Can I access my course on mobile and laptop?",
    a: "Yes. Your My Learning dashboard works smoothly across mobile, tablet, and desktop screens, and your saved progress stays synced to your account.",
  },
  {
    q: "Is payment screenshot upload treated as instant approval?",
    a: "No. Every UPI payment submission goes through manual admin verification to keep student access secure. You will see 'Payment Under Verification' until an administrator approves your transaction.",
  },
];

const ENROLLMENT_STEPS = [
  {
    step: "01",
    title: "Select your course",
    desc: "Choose the Video Course (₹2,500) or the PDF Course (₹1,400) and review what is included.",
    icon: BookOpen,
  },
  {
    step: "02",
    title: "Sign in & create order",
    desc: "Continue with your existing Leno-Raa account so your enrollment is linked directly to your profile.",
    icon: UserCheck,
  },
  {
    step: "03",
    title: "Pay via UPI QR",
    desc: "Scan the official Leno-Raa QR code, enter your UTR reference ID, and upload your payment screenshot.",
    icon: ShieldCheck,
  },
  {
    step: "04",
    title: "Unlock My Learning",
    desc: "After our team verifies your payment, access opens immediately in your private My Learning dashboard.",
    icon: GraduationCap,
  },
];

function SoapAcademyPage() {
  const { data: courses = [], isLoading } = useAcademyCourses();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[color:var(--ivory)] text-[color:var(--foreground)] overflow-x-clip">
      {/* 1. ACADEMY HERO */}
      <section className="relative pt-32 pb-16 md:pt-40 md:pb-24 px-6 lg:px-12">
        <div className="mx-auto max-w-[1360px] grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-6 space-y-6">
            <Reveal preset="label" className="text-eyebrow text-[color:var(--gold)]">
              Leno-Raa Soap Academy
            </Reveal>
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="text-display text-4xl sm:text-5xl lg:text-[3.75rem] leading-[1.08] text-[color:var(--foreground)]"
            >
              Learn the quiet craft of handmade soap making.
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="text-base sm:text-lg leading-relaxed text-[color:var(--muted-foreground)] max-w-xl"
            >
              Structured, self-paced education crafted by Leno-Raa. Choose guided video learning or
              our comprehensive digital PDF course — hosted privately inside your account once
              enrollment is verified.
            </motion.p>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-wrap items-center gap-3 pt-2"
            >
              <a href="#courses" className="btn-lux">
                Explore Courses <ArrowRight size={16} />
              </a>
              <Link to="/account/my-learning" className="btn-ghost-lux">
                <GraduationCap size={16} /> My Learning
              </Link>
            </motion.div>

            <div className="pt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs text-[color:var(--muted-foreground)]">
              <span className="inline-flex items-center gap-2">
                <ShieldCheck size={15} className="text-[color:var(--gold)]" /> Verified enrollment
                access
              </span>
              <span className="inline-flex items-center gap-2">
                <Lock size={15} className="text-[color:var(--gold)]" /> Private student materials
              </span>
              <span className="inline-flex items-center gap-2">
                <Sparkles size={15} className="text-[color:var(--gold)]" /> Self-paced learning
              </span>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 relative"
          >
            <div className="aspect-[4/3] sm:aspect-[16/11] rounded-3xl overflow-hidden border border-[color:var(--border)] bg-[color:var(--cream)] shadow-[0_24px_60px_-30px_rgba(31,26,20,0.28)]">
              <img
                src={heroIntroImg}
                alt="Handcrafted Leno-Raa botanical soaps arranged on matte stone"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="hidden sm:flex items-center gap-4 bg-[color:var(--ivory)] border border-[color:var(--border)] rounded-2xl px-5 py-4 shadow-lg absolute -bottom-6 left-6 max-w-md">
              <div className="w-10 h-10 rounded-xl bg-[color:var(--forest)] text-[color:var(--ivory)] flex items-center justify-center shrink-0">
                <GraduationCap size={18} strokeWidth={1.6} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--foreground)]">
                  Two Focused Tracks
                </div>
                <div className="text-xs text-[color:var(--muted-foreground)] mt-0.5 whitespace-nowrap">
                  Video Course (₹2,500) · PDF Course (₹1,400)
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 2. INTRODUCTION TO SOAP-MAKING EDUCATION */}
      <section className="py-16 md:py-24 border-y border-[color:var(--border)] bg-[color:var(--cream)]/45 px-6 lg:px-12">
        <div className="mx-auto max-w-[1360px] grid md:grid-cols-12 gap-10 items-center">
          <div className="md:col-span-5">
            <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[color:var(--border)] bg-[color:var(--cream)]">
              <img
                src={allSoapsImg}
                alt="Collection of Leno-Raa handmade cold-process soaps"
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
          <div className="md:col-span-7 space-y-5">
            <div className="text-eyebrow text-[color:var(--gold)]">The Academy Philosophy</div>
            <h2 className="text-display text-3xl sm:text-4xl leading-tight">
              Thoughtful formulation, taught with clarity.
            </h2>
            <p className="text-base leading-relaxed text-[color:var(--muted-foreground)]">
              Every bar created at Leno-Raa reflects deliberate craft, careful ingredient handling,
              and respect for natural botanicals. The Leno-Raa Soap Academy brings that studio
              approach to your home in two distinct formats so you can learn the way that suits
              you best.
            </p>
            <p className="text-base leading-relaxed text-[color:var(--muted-foreground)]">
              Courses are delivered exclusively inside your authenticated Leno-Raa account after
              payment verification. No scattered downloads, no separate login — one calm space for
              your orders, custom requests, and learning progress.
            </p>
          </div>
        </div>
      </section>

      {/* 3. AVAILABLE COURSES */}
      <section id="courses" className="py-20 md:py-28 px-6 lg:px-12 scroll-mt-24">
        <div className="mx-auto max-w-[1360px]">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
            <div>
              <div className="text-eyebrow text-[color:var(--gold)]">Available Courses</div>
              <h2 className="text-display text-3xl sm:text-4xl lg:text-5xl mt-2">
                Choose your learning format
              </h2>
            </div>
            <p className="text-sm text-[color:var(--muted-foreground)] max-w-md">
              Enroll individually. Course prices are verified on the server during checkout and
              access is unlocked after admin payment confirmation.
            </p>
          </div>

          {isLoading ? (
            <div className="grid md:grid-cols-2 gap-8">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="rounded-3xl border border-[color:var(--border)] bg-[color:var(--cream)]/40 h-[520px] animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-8">
              {courses.map((course, idx) => {
                const isVideo = course.course_type === "video";
                const fallbackImg = isVideo ? envHerbalImg : envNourishImg;
                return (
                  <article
                    key={course.id}
                    className="group flex flex-col rounded-3xl overflow-hidden border border-[color:var(--border)] bg-[color:var(--background)] shadow-sm transition-all duration-500 hover:-translate-y-1 hover:shadow-[0_24px_50px_-28px_rgba(31,26,20,0.28)]"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-[color:var(--cream)]">
                      <img
                        src={course.cover_image || fallbackImg}
                        alt={course.title}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
                      <div className="absolute top-4 left-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[color:var(--ivory)]/95 text-[color:var(--foreground)] text-[11px] font-semibold uppercase tracking-[0.12em] backdrop-blur-sm">
                        {isVideo ? <PlayCircle size={14} /> : <FileText size={14} />}
                        {isVideo ? "Video Course" : "PDF Course"}
                      </div>
                      <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between text-white">
                        <span className="text-xs uppercase tracking-[0.16em] text-white/85">
                          Track 0{idx + 1}
                        </span>
                        {course.duration_label && (
                          <span className="text-xs bg-black/45 backdrop-blur-sm px-3 py-1 rounded-full">
                            {course.duration_label}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col flex-1 p-7 sm:p-8">
                      <div className="flex items-start justify-between gap-4">
                        <h3 className="text-display text-2xl sm:text-3xl leading-snug">
                          {course.title}
                        </h3>
                        <div className="text-right shrink-0">
                          <div className="text-2xl font-semibold text-[color:var(--foreground)] tabular-nums">
                            {formatAcademyPrice(course.price)}
                          </div>
                          <div className="text-[11px] uppercase tracking-[0.12em] text-[color:var(--muted-foreground)]">
                            One-time
                          </div>
                        </div>
                      </div>

                      {course.subtitle && (
                        <p className="mt-2 text-sm font-medium text-[color:var(--gold)]">
                          {course.subtitle}
                        </p>
                      )}

                      <p className="mt-4 text-sm leading-relaxed text-[color:var(--muted-foreground)]">
                        {course.description}
                      </p>

                      {course.learning_outcomes?.length > 0 && (
                        <ul className="mt-6 space-y-2.5 border-t border-[color:var(--border)] pt-5">
                          {course.learning_outcomes.slice(0, 3).map((outcome, i) => (
                            <li key={i} className="flex items-start gap-2.5 text-sm">
                              <Check
                                size={16}
                                className="text-[color:var(--forest)] shrink-0 mt-0.5"
                              />
                              <span className="text-[color:var(--foreground)]/90">{outcome}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      <div className="mt-auto pt-7 flex flex-wrap gap-3">
                        <Link
                          to="/soap-academy/$slug"
                          params={{ slug: course.slug }}
                          className="btn-lux flex-1 min-w-[160px]"
                        >
                          View Course & Enroll <ArrowRight size={15} />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 4. WHAT STUDENTS WILL LEARN & 5. COURSE BENEFITS */}
      <section className="py-18 md:py-24 border-y border-[color:var(--border)] bg-[color:var(--cream)]/40 px-6 lg:px-12">
        <div className="mx-auto max-w-[1360px] grid lg:grid-cols-2 gap-12 lg:gap-16">
          <div className="space-y-6">
            <div className="text-eyebrow text-[color:var(--gold)]">What You Will Learn</div>
            <h2 className="text-display text-3xl sm:text-4xl">
              Built for clarity from first read to finished bar
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[color:var(--muted-foreground)]">
              Course modules and learning resources are published and maintained directly by the
              Leno-Raa team inside your private course dashboard. Specific module lists and uploaded
              materials are displayed on each course page as soon as they are published.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              {[
                {
                  title: "Video Learning Player",
                  desc: "Resume playback where you left off and mark lessons completed inside your account.",
                  icon: PlayCircle,
                },
                {
                  title: "Private PDF Reader",
                  desc: "Read digital manuals in-browser with authorized temporary download links.",
                  icon: FileText,
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="p-5 rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)]"
                >
                  <item.icon size={20} className="text-[color:var(--gold)] mb-3" strokeWidth={1.6} />
                  <h3 className="font-semibold text-sm text-[color:var(--foreground)]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[color:var(--muted-foreground)]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="text-eyebrow text-[color:var(--gold)]">Course Benefits</div>
            <h2 className="text-display text-3xl sm:text-4xl">A calm, protected student space</h2>
            <ul className="space-y-4">
              {[
                {
                  title: "Single Leno-Raa login",
                  desc: "Reuse your existing email or Google account. No separate Academy credentials needed.",
                },
                {
                  title: "Verified payment protection",
                  desc: "Every UPI screenshot and transaction reference is reviewed manually before unlocking access.",
                },
                {
                  title: "Strict course separation",
                  desc: "You only see and pay for the exact course you choose — Video, PDF, or both.",
                },
                {
                  title: "Synced progress across devices",
                  desc: "Switch seamlessly between desktop, tablet, and mobile without losing your place.",
                },
              ].map((b) => (
                <li
                  key={b.title}
                  className="flex items-start gap-3.5 p-4 rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)]/80"
                >
                  <div className="w-7 h-7 rounded-lg bg-[color:var(--forest)]/10 text-[color:var(--forest)] flex items-center justify-center shrink-0 mt-0.5">
                    <Check size={15} />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[color:var(--foreground)]">
                      {b.title}
                    </div>
                    <p className="text-xs leading-relaxed text-[color:var(--muted-foreground)] mt-0.5">
                      {b.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 6. HOW ENROLLMENT WORKS */}
      <section className="py-20 md:py-28 px-6 lg:px-12">
        <div className="mx-auto max-w-[1360px]">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <div className="text-eyebrow text-[color:var(--gold)]">How Enrollment Works</div>
            <h2 className="text-display text-3xl sm:text-4xl mt-2">
              Four simple steps from curiosity to My Learning
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {ENROLLMENT_STEPS.map(({ step, title, desc, icon: Icon }) => (
              <div
                key={step}
                className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)] p-6 flex flex-col"
              >
                <div className="flex items-center justify-between mb-5">
                  <div className="w-11 h-11 rounded-xl bg-[color:var(--cream)] border border-[color:var(--border)] flex items-center justify-center text-[color:var(--forest)]">
                    <Icon size={20} strokeWidth={1.6} />
                  </div>
                  <span className="text-xs font-semibold tracking-[0.16em] text-[color:var(--gold)]">
                    {step}
                  </span>
                </div>
                <h3 className="text-display text-xl text-[color:var(--foreground)]">{title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[color:var(--muted-foreground)]">
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. FREQUENTLY ASKED QUESTIONS */}
      <section className="py-18 md:py-24 border-y border-[color:var(--border)] bg-[color:var(--cream)]/40 px-6 lg:px-12">
        <div className="mx-auto max-w-[880px]">
          <div className="text-center mb-12">
            <div className="text-eyebrow text-[color:var(--gold)]">FAQ</div>
            <h2 className="text-display text-3xl sm:text-4xl mt-2">Frequently asked questions</h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--background)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left text-sm sm:text-base font-medium text-[color:var(--foreground)] hover:bg-[color:var(--cream)]/40 transition-colors"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={18}
                      className={`shrink-0 text-[color:var(--gold)] transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="px-6 pb-5 pt-4 text-sm leading-relaxed text-[color:var(--muted-foreground)] border-t border-[color:var(--border)]/60">
                          {item.a}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. SUPPORT SECTION */}
      <section className="py-20 md:py-24 px-6 lg:px-12">
        <div className="mx-auto max-w-[1160px] rounded-3xl border border-[color:var(--border)] bg-[color:var(--forest)] text-[color:var(--ivory)] p-8 sm:p-12 md:p-14 grid md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-7 space-y-4">
            <div className="text-eyebrow text-[color:var(--gold)]">Student Support</div>
            <h2 className="text-display text-3xl sm:text-4xl text-white">
              Need help with enrollment or payment verification?
            </h2>
            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              Reach our studio team directly during business hours ({businessConfig.businessHours}).
              Please keep your Course Order ID handy for quick assistance.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/contact"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[color:var(--ivory)] text-[color:var(--forest)] px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-[color:var(--gold)] hover:text-white transition-colors"
              >
                Contact Support <ArrowRight size={14} />
              </Link>
              <Link
                to="/account/my-learning"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 text-white px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] hover:bg-white/10 transition-colors"
              >
                Check My Learning
              </Link>
            </div>
          </div>

          <div className="md:col-span-5 space-y-3 text-sm text-white/85">
            <a
              href={`mailto:${businessConfig.email}`}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
            >
              <Mail size={16} className="text-[color:var(--gold)] shrink-0" />
              <span className="truncate">{businessConfig.email}</span>
            </a>
            <a
              href={`tel:${businessConfig.phone}`}
              className="flex items-center gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-colors"
            >
              <Phone size={16} className="text-[color:var(--gold)] shrink-0" />
              <span>{businessConfig.phone}</span>
            </a>
            <div className="flex items-start gap-3 p-3.5 rounded-xl bg-white/5 border border-white/10">
              <MapPin size={16} className="text-[color:var(--gold)] shrink-0 mt-0.5" />
              <span>{businessConfig.address}</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
