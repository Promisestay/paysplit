import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export function LandingView() {
  return (
    <div className="min-h-screen bg-[#05080D] text-white">
      <div className="landing-hero-bg relative overflow-hidden lg:h-[100svh] lg:min-h-[640px] lg:max-h-[1000px]">
        <header className="relative z-20">
          <div className="mx-auto flex h-24 max-w-[1440px] items-center justify-between gap-3 px-5 sm:px-8 lg:grid lg:grid-cols-[1fr_auto_1fr] lg:px-12">
            <Link
              href="/"
              className="inline-flex min-h-[40px] shrink-0 items-center gap-2.5 justify-self-start rounded-control focus-visible:outline-white"
            >
              <Image
                src="/logo.svg"
                alt=""
                width={30}
                height={30}
                priority
                unoptimized
                aria-hidden="true"
                className="h-[30px] w-[30px] shrink-0"
              />
              <span className="whitespace-nowrap text-modal-title !font-normal tracking-tight text-white">
                Paysplit
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center justify-self-center md:flex md:gap-5 lg:gap-9">
              <a
                href="#about-paysplit"
                className="inline-flex min-h-[36px] whitespace-nowrap items-center rounded-control px-2 text-button !font-normal text-white hover:text-sky-200 focus-visible:outline-white"
              >
                About PaySplit
              </a>
              <a
                href="#blog"
                className="inline-flex min-h-[36px] whitespace-nowrap items-center rounded-control px-2 text-button !font-normal text-white hover:text-sky-200 focus-visible:outline-white"
              >
                Blog
              </a>
              <a
                href="#contact"
                className="inline-flex min-h-[36px] whitespace-nowrap items-center rounded-control px-2 text-button !font-normal text-white hover:text-sky-200 focus-visible:outline-white"
              >
                Contact
              </a>
            </nav>

            <div className="flex shrink-0 items-center justify-self-end gap-3 sm:gap-5">
              <Link
                href="/login"
                data-auth-trigger="login"
                className="inline-flex min-h-[40px] whitespace-nowrap items-center gap-1.5 rounded-control px-2 text-button !font-normal text-white hover:text-sky-200 focus-visible:outline-white"
              >
                <span>Login</span>
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </Link>
              <Button asChild size="lg" className="h-10 whitespace-nowrap rounded-xl px-4 sm:h-11 sm:px-5 lg:h-12">
                <Link href="/signup" data-auth-trigger="signup">
                  Get Started
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto flex flex-col px-5 pb-0 pt-6 focus:outline-none sm:px-8 lg:relative lg:block lg:h-[calc(100%-6rem)] lg:max-w-[1440px] lg:px-12 lg:pt-0"
        >
          <div className="relative z-10 lg:absolute lg:left-12 lg:top-[20.3%] lg:w-[32%] lg:min-w-[400px] lg:max-w-[460px]">
            <h1 className="landing-headline text-white">
              We automate salary partitions that ignite financial clarity.
            </h1>

            <div
              aria-label="Mobile applications coming soon"
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <div
                aria-label="App Store mobile app — Coming soon"
                className="inline-flex h-[56px] w-[175px] items-center gap-3 rounded-xl border border-white/15 bg-[#121417]/95 px-3.5"
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-white" fill="currentColor" aria-hidden="true">
                  <path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z" />
                </svg>
                <div className="leading-tight">
                  <p className="text-caption text-slate-300">Coming soon</p>
                  <p className="text-card-title font-medium text-white">App Store</p>
                </div>
              </div>

              <div
                aria-label="Google Play mobile app — Coming soon"
                className="inline-flex h-[56px] w-[175px] items-center gap-3 rounded-xl border border-white/15 bg-[#121417]/95 px-3.5"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0 text-white" fill="currentColor" aria-hidden="true">
                  <path d="M3.609 1.814L13.792 12 3.61 22.186a1.48 1.48 0 0 1-.609-1.2V3.014c0-.49.236-.927.609-1.2zm10.89 10.893l2.302 2.302-10.937 6.333 8.635-8.635zm3.199-3.198l2.807 1.626a1 1 0 0 1 0 1.73l-2.808 1.626L15.206 12l2.492-2.491zM5.864 2.658L16.8 8.99l-2.302 2.302-8.634-8.634z" />
                </svg>
                <div className="leading-tight">
                  <p className="text-caption text-slate-300">Coming soon</p>
                  <p className="text-card-title font-medium text-white">Google play</p>
                </div>
              </div>
            </div>
          </div>

          <div className="-mx-5 mt-8 overflow-hidden sm:-mx-8 md:mx-0 md:mt-10 lg:hidden">
            <Image
              src="/images/hero-laptop.png"
              alt="Preview of the PaySplit dashboard showing salary collection balance, split allocation rules, and goal wallets"
              width={2720}
              height={1602}
              priority
              sizes="(min-width: 768px) 680px, 150vw"
              className="block h-auto w-[150%] max-w-none translate-x-[-18%] md:ml-auto md:w-[680px] md:max-w-full md:translate-x-0"
            />
          </div>
        </main>

        <div className="pointer-events-none hidden select-none lg:block">
          <Image
            src="/images/hero-laptop.png"
            alt="Preview of the PaySplit dashboard showing salary collection balance, split allocation rules, and goal wallets"
            width={2720}
            height={1602}
            priority
            sizes="(min-width: 1024px) 1320px, 100vw"
            className="block h-auto lg:absolute lg:bottom-0 lg:right-0 lg:h-[89.5%] lg:w-auto lg:max-w-none"
          />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[5] h-12 bg-gradient-to-t from-[#05080D] to-transparent"
        />
      </div>

      <footer className="bg-[#05080D] text-slate-200">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-5 py-14 sm:px-8 md:grid-cols-3 lg:px-12">
          <section id="about-paysplit" aria-labelledby="about-heading">
            <h2 id="about-heading" className="text-card-title font-medium text-white">
              About PaySplit
            </h2>
            <p className="mt-2 text-body text-slate-300">
              Automated salary partitioning for salaried professionals. Route confirmed payroll into goal-based Wallets and Beneficiaries in priority order while keeping remainders in your salary account.
            </p>
          </section>

          <section id="blog" aria-labelledby="blog-heading">
            <h2 id="blog-heading" className="text-card-title font-medium text-white">
              Blog
            </h2>
            <p className="mt-2 text-body text-slate-300">
              Salary budgeting guides, priority rule strategies, and virtual salary account updates are published directly alongside product releases.
            </p>
          </section>

          <section id="contact" aria-labelledby="contact-heading">
            <h2 id="contact-heading" className="text-card-title font-medium text-white">
              Contact
            </h2>
            <p className="mt-2 text-body text-slate-300">
              Need help setting up your salary account or identity verification? Reach our support desk from your account dashboard or sign in to continue onboarding.
            </p>
          </section>
        </div>
      </footer>
    </div>
  );
}
