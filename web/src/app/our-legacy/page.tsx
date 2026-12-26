import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChefHat, Leaf, Users } from "lucide-react";

export const metadata: Metadata = {
  title: "Our Legacy — The MFC Story",
  description:
    "Discover the story, food philosophy, milestones, and community behind Manikanta Food Court (MFC) in Visakhapatnam.",
};

const PHILOSOPHY_PILLARS = [
  {
    title: "Quality Ingredients",
    description: "Carefully sourced and always fresh.",
    Icon: Leaf,
  },
  {
    title: "Consistent Taste",
    description: "Authentic flavours prepared with care.",
    Icon: ChefHat,
  },
  {
    title: "Great Experience",
    description: "Good food, warm service and a comfortable space.",
    Icon: Users,
  },
] as const;

const JOURNEY_MILESTONES = [
  {
    title: "The Beginning",
    description:
      "MFC was established with a focus on quality and customer satisfaction.",
  },
  {
    title: "Branch Expansion",
    description: "Extended our presence to serve more customers.",
  },
  {
    title: "Today",
    description:
      "A growing food court with a loyal and ever-growing customer base.",
  },
] as const;

export default function OurLegacyPage() {
  return (
    <div className="bg-[#FCF6EA] text-[#241309]">
      {/* Dark Editorial Hero Banner */}
      <section
        aria-label="The MFC Story"
        className="relative overflow-hidden bg-[#1D0F07]"
      >
        <Image
          src="/images/legacy/dining-hero.webp"
          alt="Warm wooden dining table with a potted herb plant at Manikanta Food Court"
          fill
          priority
          sizes="100vw"
          className="object-cover object-right opacity-85"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(90deg,rgba(26,12,5,0.96)_0%,rgba(26,12,5,0.88)_42%,rgba(26,12,5,0.45)_75%,rgba(26,12,5,0.22)_100%)]"
        />

        <div className="relative mx-auto max-w-[1280px] px-5 py-14 sm:px-8 sm:py-20 lg:px-12 lg:py-24">
          <div className="max-w-xl">
            <div className="flex items-center gap-3.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#F5E6D8] sm:text-xs">
                Our Legacy
              </span>
              <span
                className="h-[1.5px] w-16 bg-[#D96A2C]"
                aria-hidden="true"
              />
            </div>

            <h1 className="mt-4 font-serif text-[clamp(2.25rem,1.4rem+3.2vw,3.75rem)] font-bold leading-[1.08] tracking-[-0.015em] text-white">
              The <span className="text-[#D95E18]">MFC</span> Story
            </h1>

            <p className="mt-4 max-w-md text-[15.5px] leading-relaxed text-[#EDE1D4] sm:text-[17px]">
              A restaurant built on good food, quality and the trust of our
              customers in Visakhapatnam.
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="mx-auto max-w-[1280px] space-y-12 px-5 py-12 sm:space-y-16 sm:px-8 sm:py-16 lg:px-12">
        {/* 1. Our Story */}
        <section
          aria-labelledby="our-story-heading"
          className="grid grid-cols-1 items-center gap-6 md:grid-cols-12 md:gap-10"
        >
          <div className="md:col-span-5">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[20px] shadow-[0_10px_28px_rgba(36,19,9,0.10)]">
              <Image
                src="/images/legacy/our-story-wok.webp"
                alt="Chef tossing spiced rice over glowing stove flames in the MFC kitchen"
                fill
                sizes="(max-width: 767px) 92vw, (max-width: 1200px) 40vw, 480px"
                className="object-cover object-center"
              />
            </div>
          </div>

          <div className="md:col-span-7 md:border-l md:border-[#E3C8AF] md:pl-10">
            <h2
              id="our-story-heading"
              className="font-serif text-[clamp(1.75rem,1.25rem+1.6vw,2.5rem)] font-bold leading-tight text-[#241309]"
            >
              Our <span className="text-[#D94F04]">Story</span>
            </h2>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#3F352E] sm:text-[16px]">
              Manikanta Food Court (MFC) was started with a simple goal — to
              serve great food in a comfortable and welcoming space. Over time,
              MFC has become a trusted dining destination for families, friends
              and food lovers in Visakhapatnam.
            </p>
          </div>
        </section>

        {/* 2. Our Food Philosophy */}
        <section
          aria-labelledby="philosophy-heading"
          className="rounded-[24px] border border-[#F0DEC9] bg-[#FCEFE1] px-6 py-7 sm:px-9 sm:py-9"
        >
          <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-4">
            <div className="lg:col-span-3 lg:pr-4">
              <h2
                id="philosophy-heading"
                className="font-serif text-[clamp(1.6rem,1.3rem+1vw,2rem)] font-bold leading-[1.15] text-[#241309]"
              >
                Our Food
                <br className="hidden lg:inline" />{" "}
                <span className="text-[#D94F04]">Philosophy</span>
              </h2>
            </div>

            <div className="grid grid-cols-1 divide-y divide-[#E5CEB8] sm:grid-cols-3 sm:divide-x sm:divide-y-0 lg:col-span-9 lg:border-l lg:border-[#E5CEB8]">
              {PHILOSOPHY_PILLARS.map(({ title, description, Icon }, idx) => (
                <div
                  key={title}
                  className={`flex items-start gap-3.5 py-4 sm:flex-col sm:items-start sm:px-5 sm:py-1 lg:flex-row lg:items-start lg:px-6 ${
                    idx === 0 ? "pt-0 sm:pl-0 lg:pl-6" : ""
                  } ${idx === PHILOSOPHY_PILLARS.length - 1 ? "pb-0 sm:pr-0" : ""}`}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/75 text-[#D94F04]">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-[15px] font-bold text-[#241309]">
                      {title}
                    </h3>
                    <p className="mt-0.5 text-[13.5px] leading-snug text-[#4E433A]">
                      {description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Our Journey */}
        <section
          aria-labelledby="journey-heading"
          className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10"
        >
          <div className="lg:col-span-4 lg:pt-2">
            <h2
              id="journey-heading"
              className="font-serif text-[clamp(1.75rem,1.25rem+1.6vw,2.35rem)] font-bold leading-tight text-[#241309]"
            >
              Our <span className="text-[#D94F04]">Journey</span>
            </h2>
            <p className="mt-1.5 text-[14.5px] text-[#4E433A]">
              Key milestones in the MFC journey.
            </p>
          </div>

          <div className="relative lg:col-span-8">
            {/* Desktop connecting timeline line */}
            <div
              aria-hidden="true"
              className="absolute left-[16%] right-[16%] top-[7px] hidden h-[2px] bg-[#E3A074] md:block"
            />

            <ol className="relative grid grid-cols-1 gap-4 border-l-2 border-[#E3A074] pl-5 md:grid-cols-3 md:gap-5 md:border-l-0 md:pl-0">
              {JOURNEY_MILESTONES.map((step) => (
                <li
                  key={step.title}
                  className="relative flex flex-col items-stretch md:items-center"
                >
                  {/* Milestone dot */}
                  <span
                    aria-hidden="true"
                    className="absolute -left-[27px] top-4 h-3.5 w-3.5 rounded-full border-2 border-[#FCF6EA] bg-[#D94F04] md:static md:mb-3 md:h-4 md:w-4"
                  />
                  <div className="flex h-full w-full flex-col rounded-[16px] border border-[#F0DEC9] bg-[#FCEFE1]/75 px-4 py-4 text-left md:text-center">
                    <h3 className="text-[15px] font-bold text-[#241309]">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-[13.5px] leading-snug text-[#4E433A]">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 4. Our People & Community */}
        <section
          aria-labelledby="community-heading"
          className="grid grid-cols-1 items-center gap-6 border-t border-[#ECDBC9] pt-10 md:grid-cols-12 md:gap-10 md:pt-12"
        >
          <div className="md:col-span-5">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-[20px] shadow-[0_10px_28px_rgba(36,19,9,0.10)]">
              <Image
                src="/images/legacy/people-community.webp"
                alt="Happy guests smiling and sharing biryani, curry, and naan together at Manikanta Food Court"
                fill
                sizes="(max-width: 767px) 92vw, (max-width: 1200px) 40vw, 480px"
                className="object-cover object-center"
              />
            </div>
          </div>

          <div className="md:col-span-7">
            <h2
              id="community-heading"
              className="font-serif text-[clamp(1.75rem,1.25rem+1.6vw,2.5rem)] font-bold leading-tight text-[#241309]"
            >
              Our <span className="text-[#D94F04]">People &amp; Community</span>
            </h2>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-[#3F352E] sm:text-[16px]">
              Our customers, team and local community are at the heart of MFC.
              We are grateful for the support and trust that have helped us grow
              and continue to serve better every day.
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/menu"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-[linear-gradient(90deg,#D95E18_0%,#B83B0B_100%)] px-6 text-sm font-bold text-white shadow-xs transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                Explore Menu
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/branches"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-[#C8B19B] bg-[#FFFCF8] px-6 text-sm font-bold text-[#241309] transition hover:border-[#D94F04] hover:text-[#D94F04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-saffron"
              >
                Visit Our Branches
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
