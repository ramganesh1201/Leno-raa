import { createFileRoute, Link, defer, Await } from "@tanstack/react-router";
import { motion, useScroll, useTransform } from "framer-motion";
import { useEffect, useRef, Suspense } from "react";
import { generateMetadata } from "@/lib/seo/metadata";
import { generateSchema } from "@/lib/seo/schema";
import { useTheme } from "@/lib/store";
import { productService } from "@/services/product.service";
import { trustPillars } from "@/lib/catalog";

import { ProductCard } from "@/components/ProductCard";
import { LuxuryEditorialCollections } from "@/components/home/LuxuryEditorialCollections";
import { SplitText } from "@/components/immersive/SplitText";
import { Reveal } from "@/components/immersive/Reveal";
import { CraftsmanshipSection } from "@/components/home/CraftsmanshipSection";

import heroIntro from "@/assets/hero-intro.webp";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: generateMetadata({
      title: "Handcrafted Luxury Skincare",
      description:
        "Discover Lenoraa's doctor-formulated, cold-processed artisanal soaps made with the finest natural botanicals.",
      path: "/",
    }),
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(generateSchema.organization()),
      },
      {
        type: "application/ld+json",
        children: JSON.stringify(generateSchema.website()),
      },
    ],
  }),
  loader: () => {
    const productsPromise = productService.getProducts();
    return {
      deferredData: defer(
        productsPromise.then((products) => ({
          products,
          trustPillars,
        })),
      ),
    };
  },
  component: Index,
});

function Index() {
  const setTheme = useTheme((s) => s.setTheme);
  useEffect(() => {
    setTheme("default");
  }, [setTheme]);

  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroY = useTransform(scrollYProgress, [0, 1], ["0%", "35%"]);
  const heroScale = useTransform(scrollYProgress, [0, 1], [1, 1.15]);
  const heroOpacity = useTransform(scrollYProgress, [0, 1], [1, 0]);

  const { deferredData } = Route.useLoaderData();

  return (
    <div className="relative">
      {/* HERO */}
      {/* DESKTOP HERO */}
      <section
        ref={heroRef}
        className="relative hidden md:flex min-h-[100svh] items-center overflow-hidden pt-24"
      >
        <motion.img
          src={heroIntro}
          alt="Handcrafted soap resting above still water at golden hour"
          width={1920}
          height={1280}
          fetchPriority="high"
          loading="eager"
          decoding="async"
          style={{ y: heroY, scale: heroScale }}
          className="absolute inset-0 h-full w-full object-cover opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[color:var(--ivory)]/40 via-transparent to-[color:var(--ivory)]" />
        <motion.div
          style={{ opacity: heroOpacity }}
          className="relative z-10 mx-auto grid w-full max-w-[1400px] gap-10 px-12 pb-24"
        >
          <Reveal
            preset="label"
            delay={0.1}
            className="text-eyebrow text-[color:var(--foreground)]/70 text-left"
          >
            Est. Nature · Doctor Formulated
          </Reveal>
          <h1 className="text-display flex flex-col font-serif text-4xl items-start leading-[1.05] tracking-normal max-w-[55%]">
            <Reveal preset="heading" delay={0.2} className="text-left">
              Nature
            </Reveal>
            <Reveal
              preset="heading"
              delay={0.4}
              className="text-left text-[color:var(--foreground)]/90"
            >
              crafted into
            </Reveal>
            <Reveal preset="heading" delay={0.6} className="text-left">
              luxury.
            </Reveal>
          </h1>
          <Reveal
            as="p"
            preset="paragraph"
            delay={0.8}
            className="mt-8 max-w-lg text-lg leading-relaxed tracking-wide text-[color:var(--foreground)]/75 text-left"
          >
            Handmade herbal cold-process soaps &amp; Ayurvedic skincare oils. Crafted in small
            batches for your daily ritual.
          </Reveal>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.7, delay: 0.3 }}
            className="flex flex-row flex-wrap gap-4 w-auto"
          >
            <Link
              to="/collections/$slug"
              params={{ slug: "all" }}
              className="btn-lux w-auto justify-center"
            >
              Shop Now
            </Link>

            <Link
              to="/collections/$slug"
              params={{ slug: "oils" }}
              className="btn-ghost-lux w-auto justify-center"
            >
              Explore Skincare Oils
            </Link>
          </motion.div>
        </motion.div>
      </section>

      {/* MOBILE HERO */}
      <section className="relative flex md:hidden min-h-[100dvh] flex-col items-center justify-between pt-[calc(72px+var(--safe-top,0px)+32px)] pb-[calc(var(--safe-bottom,0px)+32px)] px-6 overflow-hidden bg-gradient-to-b from-[color:var(--ivory)] to-[color:var(--ivory)]">
        <div className="flex flex-col items-center text-center w-full relative z-10 space-y-4">
          <Reveal
            preset="label"
            delay={0.1}
            className="text-eyebrow text-[color:var(--foreground)]/70"
          >
            Est. Nature · Doctor Formulated
          </Reveal>
          <h1 className="text-display flex flex-col font-serif text-[44px] leading-[1.05] tracking-normal items-center">
            <Reveal preset="heading" delay={0.2}>
              Nature
            </Reveal>
            <Reveal preset="heading" delay={0.3} className="text-[color:var(--foreground)]/90">
              crafted into
            </Reveal>
            <Reveal preset="heading" delay={0.4}>
              luxury.
            </Reveal>
          </h1>
          <Reveal
            as="p"
            preset="paragraph"
            delay={0.5}
            className="max-w-[300px] text-[15px] leading-relaxed tracking-wide text-[color:var(--foreground)]/75"
          >
            Handmade herbal cold-process soaps &amp; Ayurvedic skincare oils.
          </Reveal>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="relative flex-1 w-full flex items-center justify-center my-8 max-h-[45vh]"
        >
          <img
            src={heroIntro}
            alt="Handcrafted soap"
            fetchPriority="high"
            loading="eager"
            decoding="async"
            width={600}
            height={800}
            className="w-full h-full object-contain drop-shadow-2xl"
          />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="w-full flex flex-col gap-3 relative z-10"
        >
          <Link to="/collections/$slug" params={{ slug: "all" }} className="btn-lux">
            Shop Now
          </Link>
          <Link to="/customize" className="btn-ghost-lux">
            Custom Soap Studio
          </Link>
        </motion.div>
      </section>

      <Suspense fallback={null}>
        <Await promise={deferredData}>
          {({ products, trustPillars }) => {
            const featured = products.slice(0, 3);
            return (
              <>
                <LuxuryEditorialCollections />

                {/* FEATURED */}
                <section className="relative py-32">
                  <div className="mx-auto max-w-[1400px] px-6 md:px-12">
                    <div className="mb-16 text-center">
                      <Reveal
                        preset="label"
                        className="text-eyebrow text-[color:var(--muted-foreground)]"
                      >
                        Signature Bars
                      </Reveal>
                      <SplitText
                        as="h2"
                        text="The Atelier's Favourites"
                        delay={0.1}
                        className="text-display mt-4 text-4xl"
                      />
                    </div>
                    <div className="grid gap-4 md:gap-10 grid-cols-1 md:grid-cols-3">
                      {featured.map((p, i) => (
                        <ProductCard key={p.slug} product={p} index={i} />
                      ))}
                    </div>
                  </div>
                </section>

                {/* CUSTOMIZATION PROMO */}
                <section className="relative py-20">
                  <div className="mx-auto max-w-[1200px] px-6 md:px-12">
                    <div className="surface-glass rounded-3xl border border-[color:var(--gold)]/30 p-8 md:p-14 text-center shadow-sm">
                      <div className="text-eyebrow text-[color:var(--gold)]">
                        Custom Soap Studio
                      </div>
                      <h2 className="text-display mt-3 text-3xl md:text-4xl">
                        Create your own personalized handmade soaps.
                      </h2>
                      <p className="mt-4 max-w-2xl mx-auto text-sm md:text-base text-[color:var(--muted-foreground)] leading-relaxed">
                        Custom orders start at ₹140 per soap, with a minimum order of 10 soaps
                        (starting at ₹1,400). Choose your skin type, core active, and fragrance.
                      </p>
                      <div className="mt-8 flex justify-center">
                        <Link to="/customize" className="btn-lux">
                          Customize Your Batch
                        </Link>
                      </div>
                    </div>
                  </div>
                </section>

                {/* TRUST PILLARS - REDESIGNED */}
                <CraftsmanshipSection />

                {/* CTA */}
                <section className="relative py-32">
                  <div className="mx-auto max-w-4xl px-6 text-center md:px-12">
                    <SplitText
                      as="h2"
                      text="Begin where the light is warmest."
                      className="text-display text-4xl leading-tight"
                    />
                    <Reveal
                      as="p"
                      preset="paragraph"
                      delay={0.1}
                      className="mt-6 text-[color:var(--muted-foreground)]"
                    >
                      Step into the first chapter — the Radiance collection.
                    </Reveal>
                    <div className="mt-10 flex justify-center gap-3 flex-col md:flex-row w-full md:w-auto">

                        <Link
                          to="/collections/$slug"
                          params={{ slug: "radiance" }}
                          className="btn-lux w-full md:w-auto justify-center"
                        >
                          Begin the ritual
                        </Link>


                        <Link
                          to="/customize"
                          className="btn-ghost-lux w-full md:w-auto justify-center"
                        >
                          Design your own
                        </Link>

                    </div>
                  </div>
                </section>
              </>
            );
          }}
        </Await>
      </Suspense>
    </div>
  );
}
