import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="px-6 animate-fade-in space-y-16">
      <!-- Page Header -->
      <section class="pt-4 max-w-3xl space-y-4">
        <span class="text-xs font-bold uppercase tracking-wider text-sky-400 block">
          Interactive Experiments &amp; Engineering Highlights
        </span>
        <h1 class="text-4xl md:text-5xl font-extrabold text-white tracking-tight">
          Featured <span class="text-sky-400">Projects</span>
        </h1>
        <p class="text-base md:text-lg text-slate-300 leading-relaxed">
          Explore interactive web experiments alongside key commercial software systems I have architected and shipped across Formula 1, healthcare, public-sector cloud platforms, and commercial PC/console games.
        </p>
      </section>

      <!-- Featured Interactive 3D Project: Drive Through My Career -->
      <section class="rounded-3xl overflow-hidden bg-slate-800/55 border border-sky-500/40 shadow-2xl">
        <div class="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <!-- Visual 3D World Preview -->
          <div class="lg:col-span-5 relative min-h-[280px] bg-gradient-to-br from-[#1b2b44] via-[#172338] to-[#0f172a] p-6 flex flex-col justify-between overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-700/70">
            <!-- Stylized Sunset Horizon Glow -->
            <div
              class="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full blur-3xl opacity-35"
              style="background: radial-gradient(circle, #f59e0b 0%, #38bdf8 60%, transparent 100%);"
            ></div>

            <div class="relative z-10 flex items-center justify-between">
              <span class="px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-300 text-xs font-bold uppercase tracking-wider">
                Playable 3D Experience
              </span>
              <span class="text-xs font-semibold text-amber-300">Three.js • WebGL</span>
            </div>

            <!-- Stylized Isometric Road Map Graphic -->
            <div class="relative z-10 my-6 flex items-center justify-center">
              <svg viewBox="0 0 320 190" class="w-full max-w-xs drop-shadow-xl" aria-hidden="true">
                <!-- Warm Ground Plane -->
                <polygon points="160,18 304,92 160,170 16,92" fill="#d99b66" stroke="#f59e0b" stroke-opacity="0.35" stroke-width="2" />
                <!-- Asphalt Ring Road -->
                <ellipse cx="160" cy="94" rx="98" ry="48" fill="none" stroke="#1e293b" stroke-width="20" />
                <ellipse cx="160" cy="94" rx="98" ry="48" fill="none" stroke="#f8fafc" stroke-width="1.5" stroke-dasharray="7 6" stroke-opacity="0.7" />
                <!-- Central Roundabout -->
                <ellipse cx="160" cy="94" rx="26" ry="13" fill="#1e293b" stroke="#38bdf8" stroke-width="1.5" />
                <line x1="160" y1="46" x2="160" y2="81" stroke="#1e293b" stroke-width="12" />
                <line x1="160" y1="107" x2="160" y2="142" stroke="#1e293b" stroke-width="12" />
                <!-- 6 Career Landmark Pins -->
                <circle cx="82" cy="120" r="6" fill="#a855f7" stroke="#fff" stroke-width="1.5" />
                <circle cx="64" cy="84" r="6" fill="#06b6d4" stroke="#fff" stroke-width="1.5" />
                <circle cx="116" cy="52" r="6" fill="#10b981" stroke="#fff" stroke-width="1.5" />
                <circle cx="204" cy="52" r="6" fill="#f59e0b" stroke="#fff" stroke-width="1.5" />
                <circle cx="256" cy="84" r="6" fill="#3b82f6" stroke="#fff" stroke-width="1.5" />
                <circle cx="236" cy="120" r="7" fill="#ef4444" stroke="#fff" stroke-width="2" />
                <!-- Stylized 3D Car -->
                <g transform="translate(152, 128) rotate(-14)">
                  <rect x="-14" y="-8" width="28" height="16" rx="4" fill="#0ea5e9" stroke="#0f172a" stroke-width="1.5" />
                  <rect x="-7" y="-5" width="13" height="10" rx="2" fill="#e0f2fe" />
                  <rect x="11" y="-6" width="3" height="4" fill="#fef08a" />
                  <rect x="11" y="2" width="3" height="4" fill="#fef08a" />
                </g>
              </svg>
            </div>

            <div class="relative z-10 flex flex-wrap gap-2 text-[11px] font-semibold text-slate-300">
              <span class="px-2.5 py-1 rounded-md bg-slate-900/80 border border-slate-700">WASD / Arrow Keys</span>
              <span class="px-2.5 py-1 rounded-md bg-slate-900/80 border border-slate-700">Shift = Nitro Boost</span>
              <span class="px-2.5 py-1 rounded-md bg-slate-900/80 border border-slate-700">Space = Drift</span>
              <span class="px-2.5 py-1 rounded-md bg-slate-900/80 border border-slate-700">Touch Support</span>
            </div>
          </div>

          <!-- Project Info & CTA -->
          <div class="lg:col-span-7 p-7 md:p-9 flex flex-col justify-between space-y-6">
            <div class="space-y-4">
              <div class="flex flex-wrap items-center gap-2">
                <span class="px-2.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 text-xs font-semibold">
                  Interactive 3D
                </span>
                <span class="px-2.5 py-0.5 rounded bg-slate-900/80 text-slate-300 border border-slate-700 text-xs font-medium">
                  Inspired by bruno-simon.com
                </span>
              </div>

              <h2 class="text-2xl md:text-3xl font-extrabold text-white tracking-tight">
                Drive Through My Career
              </h2>

              <p class="text-sm md:text-base text-slate-300 leading-relaxed">
                Take the wheel of a 3D car and explore an interactive miniature world built around my software engineering journey. Cruise along the Career Ring Road from Ulster University to RocketFlair Studios, Civica UK, Marmalade Game Studio, ESO, and Oracle Red Bull Racing—complete with themed 3D landmarks, knockable physics props, stunt ramps, a bowling alley, a mini soccer pitch, and a live speed trap.
              </p>

              <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 text-xs">
                <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-700/70">
                  <p class="font-bold text-white">6 Career Stops</p>
                  <p class="text-slate-400 mt-0.5">2016 to Red Bull Racing</p>
                </div>
                <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-700/70">
                  <p class="font-bold text-white">Physics Mini-Games</p>
                  <p class="text-slate-400 mt-0.5">Soccer, Bowling &amp; Ramps</p>
                </div>
                <div class="p-3 rounded-xl bg-slate-900/60 border border-slate-700/70">
                  <p class="font-bold text-white">Live Speed Trap</p>
                  <p class="text-slate-400 mt-0.5">Boost, Drift &amp; Fast-Travel</p>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-4 pt-2">
              <a
                routerLink="/projects/drive-through-my-career"
                class="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-extrabold transition-all shadow-lg shadow-sky-500/20 cursor-pointer"
              >
                Launch 3D Career Drive
                <span>→</span>
              </a>
              <a
                routerLink="/about"
                class="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                Read Traditional CV
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- Commercial & Engineering Highlights -->
      <section class="space-y-8 border-t border-slate-800 pt-14">
        <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span class="text-xs font-bold uppercase tracking-wider text-sky-400">Commercial Track Record</span>
            <h2 class="text-2xl md:text-3xl font-extrabold text-white mt-1">Key Systems &amp; Shipped Titles</h2>
          </div>
          <a
            routerLink="/about"
            class="text-sm font-semibold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 cursor-pointer"
          >
            Full experience timeline
            <span>→</span>
          </a>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-8">
          <!-- 1. Red Bull Racing -->
          <article class="rounded-2xl p-7 bg-slate-800/45 border border-slate-700/70 flex flex-col justify-between space-y-5">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs font-bold uppercase tracking-wider text-sky-400">Oracle Red Bull Racing</span>
                <span class="px-2.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 text-xs font-semibold">2025 – Present</span>
              </div>
              <h3 class="text-xl font-extrabold text-white">HR Modernisation &amp; FIA Cost Cap Suite</h3>
              <p class="text-sm text-slate-300 leading-relaxed">
                Architected a new .NET MVC platform streamlining business-wide HR systems alongside Oracle HR integrations, FIA Cost Cap budget/timesheet tools, million-row SQL Server stored procedures, and Power BI dashboards.
              </p>
            </div>
            <div class="flex flex-wrap gap-2 pt-3 border-t border-slate-700/60">
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">C# &amp; .NET MVC</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Angular</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">SQL Server</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Power BI</span>
            </div>
          </article>

          <!-- 2. Surviving the Abyss -->
          <article class="rounded-2xl p-7 bg-slate-800/45 border border-slate-700/70 flex flex-col justify-between space-y-5">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs font-bold uppercase tracking-wider text-sky-400">RocketFlair Studios</span>
                <span class="px-2.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700 text-xs font-semibold">Steam / Paradox</span>
              </div>
              <h3 class="text-xl font-extrabold text-white">Surviving the Abyss</h3>
              <p class="text-sm text-slate-300 leading-relaxed">
                Developed core C# and Unity 3D gameplay systems—including navigation, quest, and Point of Interest (POI) architectures—and profiled long-session bottlenecks to achieve target frame-rate stability.
              </p>
            </div>
            <div class="space-y-4 pt-3 border-t border-slate-700/60">
              <div class="flex flex-wrap gap-2">
                <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">C#</span>
                <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Unity 3D</span>
                <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Jenkins CI</span>
              </div>
              <a
                href="https://www.youtube.com/watch?v=njF-9qjGw_4"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-2 text-xs font-bold text-sky-400 hover:text-sky-300 transition-colors"
              >
                Watch Official Trailer on YouTube ↗
              </a>
            </div>
          </article>

          <!-- 3. Marmalade Game Studio -->
          <article class="rounded-2xl p-7 bg-slate-800/45 border border-slate-700/70 flex flex-col justify-between space-y-5">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs font-bold uppercase tracking-wider text-sky-400">Marmalade Game Studio</span>
                <span class="px-2.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700 text-xs font-semibold">2023 – 2024</span>
              </div>
              <h3 class="text-xl font-extrabold text-white">Cross-Game Social Backend &amp; Unity UPM SDK</h3>
              <p class="text-sm text-slate-300 leading-relaxed">
                Built high-concurrency C# Azure Function Apps, Cosmos DB storage for millions of accounts, Kids Web Services (KWS) verification, and Unity UPM packages supporting Monopoly and Ticket to Ride.
              </p>
            </div>
            <div class="flex flex-wrap gap-2 pt-3 border-t border-slate-700/60">
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Azure Functions</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Cosmos DB</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Unity UPM</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">KWS</span>
            </div>
          </article>

          <!-- 4. Civica UK -->
          <article class="rounded-2xl p-7 bg-slate-800/45 border border-slate-700/70 flex flex-col justify-between space-y-5">
            <div class="space-y-3">
              <div class="flex items-center justify-between gap-3">
                <span class="text-xs font-bold uppercase tracking-wider text-sky-400">Civica UK</span>
                <span class="px-2.5 py-0.5 rounded bg-slate-900 text-slate-300 border border-slate-700 text-xs font-semibold">2022 – 2023</span>
              </div>
              <h3 class="text-xl font-extrabold text-white">Azure Tenant Automation CLI &amp; Document API</h3>
              <p class="text-sm text-slate-300 leading-relaxed">
                Created a C# CLI tool automating Azure app registrations and client secrets across tenants, alongside a secure document REST API powered by Azure Blob Storage and Cosmos DB for Northern Ireland public-sector services.
              </p>
            </div>
            <div class="flex flex-wrap gap-2 pt-3 border-t border-slate-700/60">
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">C# CLI</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">.NET MVC</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Blob Storage</span>
              <span class="px-2.5 py-1 rounded bg-slate-800 text-slate-200 border border-slate-700 text-xs font-medium">Cosmos DB</span>
            </div>
          </article>
        </div>
      </section>

      <section class="border-t border-slate-800 pt-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <p class="text-sm text-slate-400">
          More interactive experiments and side projects coming soon.
        </p>
        <a
          routerLink="/projects/drive-through-my-career"
          class="inline-flex items-center gap-2 text-sm font-bold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
        >
          Jump into the 3D Career Drive
          <span>→</span>
        </a>
      </section>
    </div>
  `
})
export class ProjectsComponent {}
