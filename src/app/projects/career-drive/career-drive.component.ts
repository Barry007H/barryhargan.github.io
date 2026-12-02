import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
  signal
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  CAREER_STOPS,
  CAR_PRESETS,
  CareerStop,
  CarHandlingConfig,
  CarPreset,
  SKILLS_PARK_POS,
  SocialSign,
  WORLD_HALF_SIZE
} from './career-data';
import { CarRig, createCarRig } from './car-model';
import { PropWorld } from './physics-props';
import {
  CameraMode,
  DEFAULT_ISO_ZOOM,
  InputState,
  MAX_ISO_ZOOM,
  MIN_ISO_ZOOM,
  VehicleController
} from './vehicle-controller';
import { WorldHandles, buildCareerWorld } from './world-builder';

@Component({
  selector: 'app-career-drive',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="relative w-full h-full bg-[#1a2234] select-none overflow-hidden">
      <!-- 3D WebGL Canvas -->
      <canvas
        #sceneCanvas
        class="block w-full h-full outline-none"
        [class.cursor-grabbing]="isIsoOrbiting()"
      ></canvas>

      <!-- WebGL Fallback -->
      @if (webglError()) {
        <div class="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6">
          <div class="max-w-md rounded-2xl bg-slate-900 border border-slate-700 p-7 text-center space-y-4">
            <h2 class="text-xl font-extrabold text-white">3D WebGL Unavailable</h2>
            <p class="text-sm text-slate-300">
              Your browser or device could not initialize WebGL for the 3D driving world. You can still view all of my experience on the written CV page.
            </p>
            <a
              routerLink="/about"
              class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 text-slate-950 font-bold text-sm"
            >
              View Experience &amp; CV →
            </a>
          </div>
        </div>
      }

      <!-- Top-Left Navigation & Progress HUD -->
      <div class="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
        <a
          routerLink="/projects"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 text-slate-100 border border-slate-700/80 backdrop-blur-md text-xs font-bold shadow-lg transition-colors"
        >
          ← Projects
        </a>

        <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900/85 border border-slate-700/80 backdrop-blur-md text-xs font-semibold text-slate-200 shadow-lg">
          <span class="h-2 w-2 rounded-full bg-emerald-400"></span>
          <span>Stops: <strong class="text-white">{{ visitedCount() }} / 6</strong></span>
        </div>

        <button
          type="button"
          (click)="toggleSound()"
          class="px-2.5 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700/80 backdrop-blur-md text-xs font-semibold text-slate-200 shadow-lg transition-colors"
          [title]="soundEnabled() ? 'Mute audio' : 'Enable audio'"
        >
          {{ soundEnabled() ? '🔊 Sound' : '🔇 Muted' }}
        </button>

        <button
          type="button"
          (click)="showHelp.set(!showHelp())"
          class="px-2.5 py-1.5 rounded-xl bg-slate-900/85 hover:bg-slate-800 border border-slate-700/80 backdrop-blur-md text-xs font-bold text-sky-400 shadow-lg transition-colors"
        >
          ? Controls
        </button>
      </div>

      <!-- Top-Center Quick-Jump Career Timeline Pills (Desktop) -->
      <div class="hidden xl:flex absolute top-3 left-1/2 -translate-x-1/2 z-20 items-center gap-1.5 px-2.5 py-1.5 rounded-2xl bg-slate-900/80 border border-slate-700/80 backdrop-blur-md shadow-lg">
        @for (stop of stops; track stop.id) {
          <button
            type="button"
            (click)="teleportToStop(stop)"
            class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5"
            [class]="
              activeStop()?.id === stop.id
                ? 'bg-sky-500 text-slate-950'
                : visitedIds().has(stop.id)
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/30'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            "
            [title]="'Fast-travel to ' + stop.company"
          >
            <span>{{ stop.shortName }}</span>
          </button>
        }
        <span class="h-4 w-px bg-slate-700 mx-0.5"></span>
        <button
          type="button"
          (click)="teleportToSkillsPark()"
          class="px-2.5 py-1 rounded-lg text-[11px] font-bold text-cyan-300 hover:bg-cyan-500/20 transition-all cursor-pointer"
          title="Fast-travel to Technical Skills Park"
        >
          ⚡ Skills
        </button>
      </div>

      <!-- Top-Right Interactive Minimap -->
      <div class="hidden sm:flex flex-col items-end gap-1.5 absolute top-3 right-3 z-20">
        <div class="rounded-2xl bg-slate-900/85 border border-slate-700/80 backdrop-blur-md p-2 shadow-xl">
          <div class="flex items-center justify-between px-1 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span>Career Map</span>
            <span class="text-sky-400">Click Stop</span>
          </div>
          <canvas
            #minimapCanvas
            width="156"
            height="156"
            (click)="onMinimapClick($event)"
            class="rounded-xl bg-slate-950/90 border border-slate-800 cursor-pointer block"
          ></canvas>
        </div>
      </div>

      <!-- Celebration Toast -->
      @if (toastMessage()) {
        <div class="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-30 animate-fade-in">
          <div class="px-5 py-2.5 rounded-2xl bg-slate-900/95 border border-sky-400/60 text-white text-xs sm:text-sm font-extrabold shadow-2xl backdrop-blur-md">
            {{ toastMessage() }}
          </div>
        </div>
      }

      <!-- Active Career Stop Drawer (Right Side) -->
      @if (activeStop(); as stop) {
        <aside class="absolute right-3 bottom-20 sm:bottom-16 sm:top-52 z-30 w-[calc(100%-1.5rem)] sm:w-96 max-h-[65vh] sm:max-h-[calc(100vh-18rem)] overflow-y-auto rounded-2xl bg-slate-900/92 border border-slate-700/90 backdrop-blur-xl p-5 shadow-2xl space-y-4 animate-fade-in">
          <div class="flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2">
                <span
                  class="px-2 py-0.5 rounded text-[11px] font-extrabold text-slate-950"
                  [style.backgroundColor]="stop.accentHex"
                >
                  {{ stop.yearTag }}
                </span>
                @if (stop.current) {
                  <span class="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-bold">
                    Current Role
                  </span>
                }
              </div>
              <h2 class="text-lg font-extrabold text-white leading-snug">{{ stop.company }}</h2>
              <p class="text-xs font-bold text-sky-400">{{ stop.role }}</p>
              <p class="text-[11px] text-slate-400">{{ stop.period }} • {{ stop.location }}</p>
            </div>

            <button
              type="button"
              (click)="dismissActiveStop()"
              aria-label="Close career card"
              class="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold"
            >
              ✕
            </button>
          </div>

          @if (stop.logo) {
            <div
              class="inline-flex items-center rounded-xl px-3.5 py-2 border border-slate-700/60"
              [class]="stop.logoDarkBg ? 'bg-slate-950' : 'bg-white'"
            >
              <img [src]="stop.logo" [alt]="stop.company" class="h-6 w-auto object-contain" />
            </div>
          }

          <p class="text-xs sm:text-sm text-slate-200 leading-relaxed">
            {{ stop.summary }}
          </p>

          <ul class="space-y-1.5 text-xs text-slate-300">
            @for (item of stop.highlights; track item) {
              <li class="flex items-start gap-2">
                <span class="text-sky-400 font-bold mt-0.5">•</span>
                <span>{{ item }}</span>
              </li>
            }
          </ul>

          <div class="flex flex-wrap gap-1.5 pt-1">
            @for (tech of stop.tech; track tech) {
              <span class="px-2 py-0.5 rounded bg-slate-800 text-slate-200 border border-slate-700 text-[11px] font-medium">
                {{ tech }}
              </span>
            }
          </div>

          @if (stop.externalLink; as ext) {
            <a
              [href]="ext.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold transition-colors"
            >
              {{ ext.label }} ↗
            </a>
          }
        </aside>
      }

      <!-- Social Signpost Prompt -->
      @if (activeSocial(); as social) {
        <div class="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 animate-fade-in">
          <button
            type="button"
            (click)="openSocialSign(social)"
            class="px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold shadow-xl flex items-center gap-2 cursor-pointer"
          >
            <span>Open {{ social.label }} ({{ social.subtitle }})</span>
            <span class="px-1.5 py-0.5 rounded bg-slate-950/20 text-[10px]">E</span>
          </button>
        </div>
      }

      <!-- Bottom-Left Speedometer, Boost & Mini-Game Stats -->
      <div class="absolute bottom-3 left-3 z-20 flex flex-col gap-2">
        <div class="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/85 border border-slate-700/80 backdrop-blur-md shadow-xl">
          <div class="min-w-[66px]">
            <div class="text-2xl font-extrabold text-white leading-none tabular-nums">
              {{ speedKmh() }}
            </div>
            <div class="text-[10px] font-bold uppercase tracking-wider text-sky-400 mt-0.5">
              km/h
            </div>
          </div>

          <div class="h-8 w-px bg-slate-700"></div>

          <div class="w-24 space-y-1">
            <div class="flex justify-between text-[10px] font-bold uppercase tracking-wider">
              <span class="text-slate-400">Boost</span>
              <span class="text-sky-300">{{ boostPct() }}%</span>
            </div>
            <div class="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                class="h-full bg-gradient-to-r from-sky-400 to-cyan-300 transition-all duration-75"
                [style.width.%]="boostPct()"
              ></div>
            </div>
          </div>

          <div class="hidden sm:block h-8 w-px bg-slate-700"></div>

          <div class="hidden sm:flex items-center gap-3 text-[11px] font-semibold text-slate-300">
            <span title="Soccer Goals">⚽ {{ goalsScored() }}</span>
            <span title="Bowling Pins Knocked">🎳 {{ pinsKnocked() }}/10</span>
            @if (bestSpeed() > 0) {
              <span class="text-amber-300" title="Speed Trap Best">🏎️ {{ bestSpeed() }} km/h</span>
            }
          </div>
        </div>

        <div class="hidden md:flex items-center gap-2 px-3 py-1 rounded-xl bg-slate-900/75 border border-slate-800 text-[11px] text-slate-300 backdrop-blur-sm">
          <span><strong class="text-white">WASD / Arrows</strong> Drive</span>
          <span>•</span>
          <span><strong class="text-white">Shift</strong> Boost</span>
          <span>•</span>
          <span><strong class="text-white">Space</strong> Drift</span>
          <span>•</span>
          <span><strong class="text-white">J</strong> Jump</span>
          <span>•</span>
          <span><strong class="text-white">H</strong> Horn</span>
          <span>•</span>
          <span><strong class="text-white">C</strong> Cam</span>
          <span>•</span>
          <span><strong class="text-white">Scroll / MMB</strong> Zoom &amp; Orbit</span>
        </div>
      </div>

      <!-- Bottom-Right Action Buttons -->
      <div class="absolute bottom-3 right-3 z-20 flex flex-wrap items-center justify-end gap-2">
        @if (cameraLabel() === 'Isometric') {
          <div class="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/85 border border-slate-700/80 backdrop-blur-md shadow-lg">
            <button
              type="button"
              (click)="nudgeIsoZoom(-0.1, $event)"
              title="Zoom out isometric camera (-)"
              aria-label="Zoom out isometric camera"
              class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-extrabold flex items-center justify-center transition-colors cursor-pointer"
            >
              −
            </button>
            <input
              type="range"
              [min]="minIsoZoom"
              [max]="maxIsoZoom"
              step="0.05"
              [value]="isoZoom()"
              (input)="onIsoZoomInput($any($event.target).value)"
              (change)="blurElement($event)"
              (pointerup)="blurElement($event)"
              title="Adjust isometric camera zoom (Mouse wheel or + / -)"
              aria-label="Isometric camera zoom"
              class="w-20 sm:w-24 accent-sky-400 cursor-pointer"
            />
            <button
              type="button"
              (click)="nudgeIsoZoom(0.1, $event)"
              title="Zoom in isometric camera (+)"
              aria-label="Zoom in isometric camera"
              class="w-6 h-6 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-extrabold flex items-center justify-center transition-colors cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              (click)="resetIsoZoom($event)"
              title="Reset isometric zoom to 100%"
              class="px-1.5 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 text-[11px] font-bold text-sky-300 tabular-nums cursor-pointer"
            >
              {{ Math.round(isoZoom() * 100) }}%
            </button>
            @if (isIsoRotated()) {
              <button
                type="button"
                (click)="resetIsoOrbit($event)"
                title="Reset isometric camera rotation"
                aria-label="Reset isometric camera rotation"
                class="px-1.5 py-0.5 rounded bg-slate-800/90 hover:bg-slate-700 text-[11px] font-bold text-amber-300 cursor-pointer"
              >
                🧭
              </button>
            }
          </div>
        }
        <button
          type="button"
          (click)="toggleGarage($event)"
          class="px-3 py-2 rounded-xl border backdrop-blur-md text-xs font-extrabold shadow-lg transition-colors cursor-pointer"
          [class]="
            showGarage()
              ? 'bg-sky-500 text-slate-950 border-sky-400'
              : 'bg-slate-900/90 hover:bg-slate-800 text-sky-300 border-sky-500/50'
          "
        >
          🏎️ Garage ({{ activeCar().name.split(' ')[0] }}) (G)
        </button>
        <button
          type="button"
          (click)="cycleCamera($event)"
          class="px-3 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 text-slate-200 border border-slate-700/80 backdrop-blur-md text-xs font-bold shadow-lg transition-colors"
        >
          🎥 {{ cameraLabel() }} (C)
        </button>
        <button
          type="button"
          (click)="resetCar()"
          class="px-3 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 text-slate-200 border border-slate-700/80 backdrop-blur-md text-xs font-bold shadow-lg transition-colors"
        >
          ↺ Reset Car (R)
        </button>
        <button
          type="button"
          (click)="resetProps()"
          class="px-3 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800 text-slate-200 border border-slate-700/80 backdrop-blur-md text-xs font-bold shadow-lg transition-colors"
        >
          🎳 Reset Props
        </button>
        <button
          type="button"
          (click)="showTouchControls.set(!showTouchControls())"
          class="md:hidden px-3 py-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/40 backdrop-blur-md text-xs font-bold shadow-lg"
        >
          🎮 Pad
        </button>
      </div>

      <!-- Mobile / Touch Driving Controls -->
      @if (showTouchControls()) {
        <div class="absolute bottom-20 inset-x-3 z-20 flex items-end justify-between pointer-events-none">
          <div class="flex gap-2 pointer-events-auto">
            <button
              type="button"
              (pointerdown)="setTouchInput('left', true)"
              (pointerup)="setTouchInput('left', false)"
              (pointerleave)="setTouchInput('left', false)"
              class="w-14 h-14 rounded-2xl bg-slate-900/85 border border-slate-600 text-white text-xl font-bold active:bg-sky-500 active:text-slate-950"
            >
              ◀
            </button>
            <button
              type="button"
              (pointerdown)="setTouchInput('right', true)"
              (pointerup)="setTouchInput('right', false)"
              (pointerleave)="setTouchInput('right', false)"
              class="w-14 h-14 rounded-2xl bg-slate-900/85 border border-slate-600 text-white text-xl font-bold active:bg-sky-500 active:text-slate-950"
            >
              ▶
            </button>
          </div>

          <div class="flex gap-2 pointer-events-auto">
            <button
              type="button"
              (pointerdown)="setTouchInput('boost', true)"
              (pointerup)="setTouchInput('boost', false)"
              (pointerleave)="setTouchInput('boost', false)"
              class="px-3.5 h-14 rounded-2xl bg-amber-500/90 text-slate-950 text-xs font-extrabold"
            >
              BOOST
            </button>
            <button
              type="button"
              (pointerdown)="setTouchInput('backward', true)"
              (pointerup)="setTouchInput('backward', false)"
              (pointerleave)="setTouchInput('backward', false)"
              class="w-14 h-14 rounded-2xl bg-slate-900/85 border border-slate-600 text-white text-sm font-bold"
            >
              REV
            </button>
            <button
              type="button"
              (pointerdown)="setTouchInput('forward', true)"
              (pointerup)="setTouchInput('forward', false)"
              (pointerleave)="setTouchInput('forward', false)"
              class="w-16 h-14 rounded-2xl bg-sky-500 text-slate-950 text-sm font-extrabold"
            >
              GAS
            </button>
          </div>
        </div>
      }

      <!-- Garage & Car Handling Configurator Menu -->
      @if (showGarage()) {
        <section class="absolute bottom-16 right-3 z-40 w-[calc(100%-1.5rem)] sm:w-[410px] max-h-[76vh] overflow-y-auto rounded-2xl bg-slate-900/95 border border-slate-700/90 backdrop-blur-xl p-4 shadow-2xl space-y-4 animate-fade-in">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="text-sm font-extrabold text-white">Car Garage &amp; Tuning</h3>
              <p class="text-[11px] text-slate-400">Pick any vehicle &amp; customize speed, turning, and drift.</p>
            </div>
            <button
              type="button"
              (click)="showGarage.set(false)"
              class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold"
            >
              ✕
            </button>
          </div>

          <!-- All Cars Selector List -->
          <div class="space-y-2">
            @for (car of carPresets; track car.id) {
              @let tune = getCarHandling(car.id);
              <button
                type="button"
                (click)="selectCar(car, $event)"
                class="w-full text-left p-3 rounded-xl border transition-all cursor-pointer space-y-2"
                [class]="
                  activeCar().id === car.id
                    ? 'bg-sky-500/15 border-sky-400 shadow-md'
                    : 'bg-slate-800/60 border-slate-700/70 hover:bg-slate-800 hover:border-slate-600'
                "
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="flex items-center gap-2 min-w-0">
                    <span
                      class="h-2.5 w-2.5 rounded-full shrink-0"
                      [style.backgroundColor]="car.accentHex"
                    ></span>
                    <span class="text-xs font-extrabold text-white truncate">{{ car.name }}</span>
                  </div>
                  <span
                    class="px-2 py-0.5 rounded text-[10px] font-bold shrink-0"
                    [class]="
                      activeCar().id === car.id
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-900 text-slate-300 border border-slate-700'
                    "
                  >
                    {{ car.badge }}
                  </span>
                </div>

                <div class="flex items-center justify-between gap-3 text-[10px] text-slate-400">
                  <span class="truncate">{{ car.subtitle }}</span>
                  <div class="flex items-center gap-2 shrink-0 font-semibold text-slate-300">
                    <span>⚡ {{ Math.round(tune.topSpeed * 4.2) }}</span>
                    <span>↪ {{ tune.turnSpeed.toFixed(1) }}</span>
                    <span>💨 {{ tune.driftFactor }}%</span>
                  </div>
                </div>
              </button>
            }
          </div>

          <!-- Live Handling Sliders for Selected Car -->
          <div class="pt-3 border-t border-slate-800 space-y-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-extrabold text-sky-400 uppercase tracking-wider">
                Tune: {{ activeCar().name }}
              </span>
              <button
                type="button"
                (click)="resetCarTune($event)"
                class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-300 border border-slate-700 cursor-pointer"
              >
                Reset Stock
              </button>
            </div>

            <!-- Top Speed Slider -->
            <div class="space-y-1">
              <div class="flex justify-between text-[11px] font-semibold">
                <span class="text-slate-300">Top Speed (Boost: {{ Math.round(activeHandling().boostSpeed * 4.2) }} km/h)</span>
                <span class="text-white tabular-nums">{{ Math.round(activeHandling().topSpeed * 4.2) }} km/h</span>
              </div>
              <input
                type="range"
                min="20"
                max="50"
                step="1"
                [value]="activeHandling().topSpeed"
                (input)="updateSpeed($any($event.target).value)"
                (change)="blurElement($event)"
                (pointerup)="blurElement($event)"
                class="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            <!-- Turning Responsiveness Slider -->
            <div class="space-y-1">
              <div class="flex justify-between text-[11px] font-semibold">
                <span class="text-slate-300">Turning Speed</span>
                <span class="text-white tabular-nums">{{ activeHandling().turnSpeed.toFixed(2) }}x</span>
              </div>
              <input
                type="range"
                min="1.5"
                max="4.0"
                step="0.05"
                [value]="activeHandling().turnSpeed"
                (input)="updateTurnSpeed($any($event.target).value)"
                (change)="blurElement($event)"
                (pointerup)="blurElement($event)"
                class="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            <!-- Drift Ease Slider -->
            <div class="space-y-1">
              <div class="flex justify-between text-[11px] font-semibold">
                <span class="text-slate-300">Drift Ease (Grip ↔ Slide)</span>
                <span class="text-white tabular-nums">{{ activeHandling().driftFactor }}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                step="2"
                [value]="activeHandling().driftFactor"
                (input)="updateDriftFactor($any($event.target).value)"
                (change)="blurElement($event)"
                (pointerup)="blurElement($event)"
                class="w-full accent-emerald-400 cursor-pointer"
              />
              <div class="flex justify-between text-[10px] text-slate-500">
                <span>Tight F1 Grip</span>
                <span>Balanced</span>
                <span>Easy Drift</span>
              </div>
            </div>
          </div>
        </section>
      }

      <!-- Controls Help Modal -->
      @if (showHelp()) {
        <div class="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div class="max-w-md w-full rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 shadow-2xl">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-extrabold text-white">Driving Controls &amp; Attractions</h3>
              <button
                type="button"
                (click)="showHelp.set(false)"
                class="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white text-xs font-bold"
              >
                ✕
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2.5 text-xs">
              <div class="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                <span class="font-bold text-sky-400 block">W A S D / Arrows</span>
                <span class="text-slate-300">Drive &amp; Steer</span>
              </div>
              <div class="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                <span class="font-bold text-sky-400 block">Shift</span>
                <span class="text-slate-300">Nitro Boost</span>
              </div>
              <div class="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                <span class="font-bold text-sky-400 block">Space</span>
                <span class="text-slate-300">Handbrake Drift</span>
              </div>
              <div class="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                <span class="font-bold text-sky-400 block">J / H / R</span>
                <span class="text-slate-300">Jump / Horn / Reset</span>
              </div>
              <div class="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                <span class="font-bold text-sky-400 block">C / Wheel / MMB</span>
                <span class="text-slate-300">Cam, Zoom &amp; Orbit</span>
              </div>
              <div class="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                <span class="font-bold text-sky-400 block">G</span>
                <span class="text-slate-300">Car Garage &amp; Tuning</span>
              </div>
            </div>
            <p class="text-xs text-slate-300 leading-relaxed">
              Follow the Career Ring Road clockwise from <strong class="text-white">Ulster University (2016)</strong> to <strong class="text-white">Oracle Red Bull Racing (2025+)</strong>, smash the <strong class="text-white">BARRY</strong> blocks &amp; Skills pyramid, score in the North Soccer Pitch, bowl a strike in the South Alley, hit the 3 stunt ramps, and blast through the East Speed Trap!
            </p>
            <button
              type="button"
              (click)="showHelp.set(false)"
              class="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              Back to Driving
            </button>
          </div>
        </div>
      }

      <!-- Initial Welcome Card (dismisses on click OR any drive key) -->
      @if (showWelcome()) {
        <div class="absolute inset-0 z-30 flex items-center justify-center pointer-events-none p-4">
          <div class="pointer-events-auto max-w-md w-full rounded-3xl bg-slate-900/90 border border-sky-400/50 backdrop-blur-xl p-6 text-center space-y-4 shadow-2xl animate-fade-in">
            <span class="inline-block px-3 py-1 rounded-full bg-sky-500/20 text-sky-300 border border-sky-500/30 text-[11px] font-extrabold uppercase tracking-wider">
              Interactive 3D Career World
            </span>
            <h1 class="text-2xl font-extrabold text-white">Drive Through Barry's Career</h1>
            <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Use <strong class="text-white">WASD</strong> or <strong class="text-white">Arrow Keys</strong> to drive, <strong class="text-white">Shift</strong> for Nitro Boost, and <strong class="text-white">Space</strong> to drift. Park on glowing pads to read my CV, or smash into props, ramps, soccer, and bowling!
            </p>
            <div class="flex items-center justify-center gap-3 pt-1">
              <button
                type="button"
                (click)="showWelcome.set(false)"
                class="px-6 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-extrabold shadow-lg shadow-sky-500/25 cursor-pointer"
              >
                Start Driving →
              </button>
            </div>
          </div>
        </div>
      }
    </div>
  `
})
export class CareerDriveComponent implements AfterViewInit, OnDestroy {
  @ViewChild('sceneCanvas', { static: true })
  private sceneCanvasRef!: ElementRef<HTMLCanvasElement>;

  @ViewChild('minimapCanvas')
  private minimapCanvasRef?: ElementRef<HTMLCanvasElement>;

  private readonly ngZone = inject(NgZone);
  private readonly router = inject(Router);

  protected readonly Math = Math;
  protected readonly minIsoZoom = MIN_ISO_ZOOM;
  protected readonly maxIsoZoom = MAX_ISO_ZOOM;
  protected readonly stops = CAREER_STOPS;
  protected readonly carPresets = CAR_PRESETS;
  protected readonly activeCar = signal<CarPreset>(CAR_PRESETS[0]);
  protected readonly activeHandling = signal<CarHandlingConfig>({ ...CAR_PRESETS[0].handling });
  protected readonly showGarage = signal(false);
  protected readonly visitedIds = signal<Set<string>>(new Set());
  protected readonly visitedCount = signal(0);
  protected readonly activeStop = signal<CareerStop | null>(null);
  protected readonly activeSocial = signal<SocialSign | null>(null);
  protected readonly speedKmh = signal(0);
  protected readonly boostPct = signal(100);
  protected readonly goalsScored = signal(0);
  protected readonly pinsKnocked = signal(0);
  protected readonly bestSpeed = signal(0);
  protected readonly cameraLabel = signal('Isometric');
  protected readonly isoZoom = signal(DEFAULT_ISO_ZOOM);
  protected readonly isIsoOrbiting = signal(false);
  protected readonly isIsoRotated = signal(false);
  protected readonly soundEnabled = signal(true);
  protected readonly showWelcome = signal(true);
  protected readonly showHelp = signal(false);
  protected readonly showTouchControls = signal(false);
  protected readonly toastMessage = signal<string | null>(null);
  protected readonly webglError = signal(false);

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private carRig: CarRig | null = null;
  private vehicle: VehicleController | null = null;
  private readonly customTunes = new Map<string, CarHandlingConfig>(
    CAR_PRESETS.map((c) => [c.id, { ...c.handling }])
  );
  private propWorld: PropWorld | null = null;
  private worldHandles: WorldHandles | null = null;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private audioCtx: AudioContext | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private dismissedStopId: string | null = null;
  private isOrbitDragging = false;
  private lastOrbitX = 0;
  private lastOrbitY = 0;

  private readonly input: InputState = {
    forward: false,
    backward: false,
    left: false,
    right: false,
    boost: false,
    drift: false,
    jump: false
  };

  private readonly keyDownHandler = (e: KeyboardEvent) => this.onKeyDown(e);
  private readonly keyUpHandler = (e: KeyboardEvent) => this.onKeyUp(e);
  private readonly wheelHandler = (e: WheelEvent) => this.onCanvasWheel(e);
  private readonly mouseDownHandler = (e: MouseEvent) => this.onCanvasMouseDown(e);
  private readonly auxClickHandler = (e: MouseEvent) => this.onCanvasAuxClick(e);
  private readonly mouseMoveHandler = (e: MouseEvent) => this.onWindowMouseMove(e);
  private readonly mouseUpHandler = (e: MouseEvent) => this.onWindowMouseUp(e);
  private readonly windowBlurHandler = () => this.endOrbitDrag();

  ngAfterViewInit(): void {
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
      this.showTouchControls.set(true);
    }
    this.initScene();
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.keyDownHandler);
      window.removeEventListener('keyup', this.keyUpHandler);
      window.removeEventListener('mousemove', this.mouseMoveHandler);
      window.removeEventListener('mouseup', this.mouseUpHandler);
      window.removeEventListener('blur', this.windowBlurHandler);
    }
    const canvas = this.sceneCanvasRef?.nativeElement;
    canvas?.removeEventListener('wheel', this.wheelHandler);
    canvas?.removeEventListener('mousedown', this.mouseDownHandler);
    canvas?.removeEventListener('auxclick', this.auxClickHandler);
    this.resizeObserver?.disconnect();
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.audioCtx?.close().catch(() => undefined);

    if (this.scene) {
      this.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            m?.dispose();
          }
        }
      });
    }
    this.envRT?.dispose();
    this.renderer?.dispose();
  }

  private initScene(): void {
    const canvas = this.sceneCanvasRef.nativeElement;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight - 80;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    } catch {
      this.webglError.set(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe8b489);
    scene.fog = new THREE.Fog(0xe8b489, 145, 340);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 0.8;
    roomEnv.dispose();
    pmrem.dispose();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 520);
    camera.position.set(13.3, 15.7, 78.8);
    this.camera = camera;

    // Warm sunlit lighting inspired by Bruno Simon
    const hemi = new THREE.HemisphereLight(0xfff7ed, 0x7c4a2d, 1.05);
    scene.add(hemi);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.85);
    sunLight.position.set(36, 54, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 165;
    const d = 56;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // Physics world + mini-game callbacks
    const propWorld = new PropWorld({
      onBowlingUpdate: (knocked, total, isNewStrike) => {
        this.ngZone.run(() => {
          this.pinsKnocked.set(knocked);
          if (isNewStrike) {
            this.playChime('strike');
            this.showToast(`🎳 STRIKE! All ${total} pins down!`);
            this.worldHandles?.triggerConfetti(new THREE.Vector3(0, 1.5, 116), 0xfacc15);
          }
        });
      },
      onGoalScored: (totalGoals, goalPos) => {
        this.ngZone.run(() => {
          this.goalsScored.set(totalGoals);
          this.playChime('goal');
          this.showToast(`⚽ GOAL! Score: ${totalGoals}`);
          this.worldHandles?.triggerConfetti(goalPos, 0x22c55e);
        });
      },
      onPropHit: (speed) => {
        if (speed > 4) {
          this.playThud(Math.min(1, speed / 20));
        }
      }
    });
    this.propWorld = propWorld;

    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const worldHandles = buildCareerWorld(scene, propWorld, maxAniso);
    this.worldHandles = worldHandles;

    const carRig = createCarRig(scene, this.activeCar());
    this.carRig = carRig;
    const vehicle = new VehicleController(scene, carRig, propWorld, sunLight);
    vehicle.setHandling(this.activeHandling());
    this.vehicle = vehicle;

    // Keyboard, Mouse & Resize listeners outside Angular zone
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('keydown', this.keyDownHandler);
      window.addEventListener('keyup', this.keyUpHandler);
      window.addEventListener('mousemove', this.mouseMoveHandler);
      window.addEventListener('mouseup', this.mouseUpHandler);
      window.addEventListener('blur', this.windowBlurHandler);
      canvas.addEventListener('wheel', this.wheelHandler, { passive: false });
      canvas.addEventListener('mousedown', this.mouseDownHandler);
      canvas.addEventListener('auxclick', this.auxClickHandler);

      this.resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || !this.renderer || !this.camera) return;
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h, false);
      });
      this.resizeObserver.observe(canvas);

      let lastTime = performance.now();
      let elapsed = 0;
      let hudTick = 0;

      const animate = (now: number): void => {
        this.rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        elapsed += dt;
        hudTick += dt;

        const telemetry = vehicle.step(dt, this.input, camera, (impact) => {
          this.playThud(Math.min(0.8, impact / 18));
        });
        worldHandles.updateAnimations(elapsed, dt);

        // Speed trap gate check (at x=64, z=0, halfWidth=7)
        const trap = worldHandles.speedTrap;
        if (
          trap.cooldown <= 0 &&
          Math.abs(telemetry.x - trap.x) < 2.2 &&
          Math.abs(telemetry.z - trap.z) < trap.halfWidth
        ) {
          trap.cooldown = 2.0;
          const isRecord = telemetry.kmh > this.bestSpeed();
          trap.updateReadout(telemetry.kmh, isRecord);
          this.ngZone.run(() => {
            if (isRecord) {
              this.bestSpeed.set(telemetry.kmh);
              this.playChime('record');
              this.showToast(`🏎️ NEW SPEED TRAP RECORD: ${telemetry.kmh} km/h!`);
            } else {
              this.showToast(`🏎️ Speed Trap: ${telemetry.kmh} km/h`);
            }
          });
        }

        // Update HUD & Minimap at ~18Hz
        if (hudTick >= 0.055) {
          hudTick = 0;
          this.checkProximityZones(telemetry.x, telemetry.z);
          this.drawMinimap(telemetry.x, telemetry.z, telemetry.yaw);
          this.ngZone.run(() => {
            this.speedKmh.set(telemetry.kmh);
            this.boostPct.set(telemetry.boostPct);
          });
        }

        renderer.render(scene, camera);
      };

      this.rafId = requestAnimationFrame(animate);
    });
  }

  private checkProximityZones(x: number, z: number): void {
    if (!this.worldHandles) return;

    let nearestStop: CareerStop | null = null;
    for (const sv of this.worldHandles.stopVisuals) {
      const dist = Math.hypot(x - sv.stop.pos.x, z - sv.stop.pos.z);
      if (dist <= sv.stop.triggerRadius) {
        nearestStop = sv.stop;
        if (!sv.visited) {
          sv.visited = true;
          sv.padRingMat.color.setHex(0x22c55e);
          this.ngZone.run(() => {
            const next = new Set(this.visitedIds());
            next.add(sv.stop.id);
            this.visitedIds.set(next);
            this.visitedCount.set(next.size);
            this.playChime('discover');
            this.showToast(`📍 Discovered ${sv.stop.company} (${next.size}/6)`);
          });
        }
        break;
      }
    }

    if (nearestStop) {
      if (this.dismissedStopId !== nearestStop.id && this.activeStop()?.id !== nearestStop.id) {
        this.ngZone.run(() => this.activeStop.set(nearestStop));
      }
    } else {
      this.dismissedStopId = null;
      if (this.activeStop() !== null) {
        this.ngZone.run(() => this.activeStop.set(null));
      }
    }

    // Social pads
    let nearSocial: SocialSign | null = null;
    for (const sp of this.worldHandles.socialPads) {
      const dist = Math.hypot(x - sp.sign.pos.x, z - sp.sign.pos.z);
      if (dist <= 3.0) {
        nearSocial = sp.sign;
        break;
      }
    }
    if (nearSocial?.id !== this.activeSocial()?.id) {
      this.ngZone.run(() => this.activeSocial.set(nearSocial));
    }
  }

  private drawMinimap(carX: number, carZ: number, carYaw: number): void {
    const canvas = this.minimapCanvasRef?.nativeElement;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const worldSpan = WORLD_HALF_SIZE * 2;
    const toMap = (wx: number, wz: number): [number, number] => [
      ((wx + WORLD_HALF_SIZE) / worldSpan) * w,
      ((wz + WORLD_HALF_SIZE) / worldSpan) * h
    ];

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#0b1322';
    ctx.fillRect(0, 0, w, h);

    // Draw career ring road loop
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const ringPts: [number, number][] = [
      [-84, 68], [-108, -28], [-56, -100], [56, -100], [108, -20], [80, 72], [0, 72], [-84, 68]
    ];
    ringPts.forEach(([rx, rz], i) => {
      const [mx, my] = toMap(rx, rz);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.stroke();

    // Spokes
    ctx.lineWidth = 2.5;
    for (const [x1, z1, x2, z2] of [
      [0, -98, 0, 102],
      [-98, 0, 98, 0]
    ]) {
      const [mx1, my1] = toMap(x1, z1);
      const [mx2, my2] = toMap(x2, z2);
      ctx.beginPath();
      ctx.moveTo(mx1, my1);
      ctx.lineTo(mx2, my2);
      ctx.stroke();
    }

    // Mini-game & Skills Park icons
    const [sx, sy] = toMap(0, -56);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(sx - 4, sy - 4, 8, 8);
    const [bx, by] = toMap(0, 110);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(bx - 3, by - 4, 6, 8);
    const [kx, ky] = toMap(SKILLS_PARK_POS.x, SKILLS_PARK_POS.z);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(kx - 8, ky - 5, 16, 10);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    ctx.strokeRect(kx - 8, ky - 5, 16, 10);

    // Career stops
    const visited = this.visitedIds();
    for (const stop of CAREER_STOPS) {
      const [mx, my] = toMap(stop.pos.x, stop.pos.z);
      ctx.beginPath();
      ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = visited.has(stop.id) ? '#22c55e' : stop.accentHex;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    }

    // Car marker arrow
    const [cx, cy] = toMap(carX, carZ);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-carYaw + Math.PI);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private onKeyDown(e: KeyboardEvent): void {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.showWelcome()) {
      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code.startsWith('Arrow')
      ) {
        this.ngZone.run(() => this.showWelcome.set(false));
      }
    }

    switch (code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.forward = true;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.backward = true;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = true;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = true;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.input.boost = true;
        break;
      case 'Space':
        this.input.drift = true;
        break;
      case 'KeyJ':
        this.input.jump = true;
        break;
      case 'KeyH':
        this.vehicle?.triggerHorn();
        this.playHorn();
        break;
      case 'KeyC':
        this.ngZone.run(() => this.cycleCamera());
        break;
      case 'Equal':
      case 'NumpadAdd':
        if (this.vehicle?.cameraMode === 'isometric') {
          e.preventDefault();
          this.ngZone.run(() => this.nudgeIsoZoom(0.1));
        }
        break;
      case 'Minus':
      case 'NumpadSubtract':
        if (this.vehicle?.cameraMode === 'isometric') {
          e.preventDefault();
          this.ngZone.run(() => this.nudgeIsoZoom(-0.1));
        }
        break;
      case 'KeyG':
        this.ngZone.run(() => this.showGarage.update((s) => !s));
        break;
      case 'KeyR':
        this.ngZone.run(() => this.resetCar());
        break;
      case 'KeyE': {
        const social = this.activeSocial();
        if (social) {
          this.ngZone.run(() => this.openSocialSign(social));
        }
        break;
      }
      case 'Escape':
        this.ngZone.run(() => {
          this.dismissActiveStop();
          this.showHelp.set(false);
          this.showGarage.set(false);
        });
        break;
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    switch (e.code) {
      case 'KeyW':
      case 'ArrowUp':
        this.input.forward = false;
        break;
      case 'KeyS':
      case 'ArrowDown':
        this.input.backward = false;
        break;
      case 'KeyA':
      case 'ArrowLeft':
        this.input.left = false;
        break;
      case 'KeyD':
      case 'ArrowRight':
        this.input.right = false;
        break;
      case 'ShiftLeft':
      case 'ShiftRight':
        this.input.boost = false;
        break;
      case 'Space':
        this.input.drift = false;
        break;
      case 'KeyJ':
        this.input.jump = false;
        break;
    }
  }

  protected setTouchInput(key: keyof InputState, value: boolean): void {
    this.showWelcome.set(false);
    this.input[key] = value;
  }

  protected teleportToStop(stop: CareerStop): void {
    if (!this.vehicle) return;
    this.showWelcome.set(false);
    this.dismissedStopId = null;
    this.vehicle.teleport(stop.pos.x, stop.pos.z, stop.spawnOffset.yaw);
    this.activeStop.set(stop);
    if (!this.visitedIds().has(stop.id)) {
      const next = new Set(this.visitedIds());
      next.add(stop.id);
      this.visitedIds.set(next);
      this.visitedCount.set(next.size);
      const match = this.worldHandles?.stopVisuals.find((s) => s.stop.id === stop.id);
      if (match) {
        match.visited = true;
        match.padRingMat.color.setHex(0x22c55e);
      }
    }
    this.showToast(`📍 Teleported to ${stop.company}`);
  }

  protected teleportToSkillsPark(): void {
    if (!this.vehicle) return;
    this.showWelcome.set(false);
    this.dismissActiveStop();
    this.vehicle.teleport(SKILLS_PARK_POS.x, SKILLS_PARK_POS.z - 19, 0);
    this.showToast('⚡ Teleported to Technical Skills Park');
  }

  protected onMinimapClick(event: MouseEvent): void {
    const canvas = this.minimapCanvasRef?.nativeElement;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const span = WORLD_HALF_SIZE * 2;
    const wx = ((event.clientX - rect.left) / rect.width) * span - WORLD_HALF_SIZE;
    const wz = ((event.clientY - rect.top) / rect.height) * span - WORLD_HALF_SIZE;

    if (Math.hypot(wx - SKILLS_PARK_POS.x, wz - SKILLS_PARK_POS.z) < 24) {
      this.teleportToSkillsPark();
      return;
    }

    let closest: CareerStop | null = null;
    let bestDist = 36;
    for (const stop of CAREER_STOPS) {
      const d = Math.hypot(wx - stop.pos.x, wz - stop.pos.z);
      if (d < bestDist) {
        bestDist = d;
        closest = stop;
      }
    }
    if (closest) {
      this.teleportToStop(closest);
    }
  }

  protected dismissActiveStop(): void {
    const current = this.activeStop();
    if (current) {
      this.dismissedStopId = current.id;
    }
    this.activeStop.set(null);
  }

  protected openSocialSign(social: SocialSign): void {
    if (social.isInternalRoute) {
      this.router.navigateByUrl(social.url);
    } else if (typeof window !== 'undefined') {
      window.open(social.url, '_blank', 'noopener,noreferrer');
    }
  }

  protected toggleGarage(event?: Event): void {
    (event?.currentTarget as HTMLElement | null)?.blur();
    this.showGarage.update((open) => !open);
  }

  protected getCarHandling(carId: string): CarHandlingConfig {
    return this.customTunes.get(carId) ?? CAR_PRESETS[0].handling;
  }

  protected selectCar(preset: CarPreset, event?: Event): void {
    (event?.currentTarget as HTMLElement | null)?.blur();
    this.activeCar.set(preset);
    const tune = { ...(this.customTunes.get(preset.id) ?? preset.handling) };
    this.activeHandling.set(tune);
    this.vehicle?.setHandling(tune);
    this.carRig?.switchCar(preset);
    this.showToast(`🏎️ Switched to ${preset.name}`);
  }

  protected updateSpeed(val: string): void {
    const topSpeed = Number(val);
    if (!Number.isFinite(topSpeed)) return;
    const stock = this.activeCar().handling;
    const ratio = topSpeed / stock.topSpeed;
    this.applyActiveHandling({
      ...this.activeHandling(),
      topSpeed,
      boostSpeed: Math.round(stock.boostSpeed * ratio),
      acceleration: Math.round(stock.acceleration * (0.5 + 0.5 * ratio))
    });
  }

  protected updateTurnSpeed(val: string): void {
    const turnSpeed = Number(val);
    if (!Number.isFinite(turnSpeed)) return;
    this.applyActiveHandling({ ...this.activeHandling(), turnSpeed });
  }

  protected updateDriftFactor(val: string): void {
    const driftFactor = Number(val);
    if (!Number.isFinite(driftFactor)) return;
    this.applyActiveHandling({ ...this.activeHandling(), driftFactor });
  }

  protected resetCarTune(event?: Event): void {
    (event?.currentTarget as HTMLElement | null)?.blur();
    const stock = { ...this.activeCar().handling };
    this.applyActiveHandling(stock);
    this.showToast(`↺ Reset ${this.activeCar().name} to stock tune`);
  }

  protected blurElement(event: Event): void {
    (event.target as HTMLElement | null)?.blur();
  }

  private applyActiveHandling(next: CarHandlingConfig): void {
    this.customTunes.set(this.activeCar().id, { ...next });
    this.activeHandling.set(next);
    this.vehicle?.setHandling(next);
  }

  protected cycleCamera(event?: Event): void {
    (event?.currentTarget as HTMLElement | null)?.blur();
    this.endOrbitDrag();
    if (!this.vehicle) return;
    const mode: CameraMode = this.vehicle.cycleCamera();
    this.cameraLabel.set(mode === 'isometric' ? 'Isometric' : 'Chase');
  }

  protected onIsoZoomInput(val: string): void {
    const zoom = Number(val);
    if (!Number.isFinite(zoom)) return;
    this.applyIsoZoom(zoom);
  }

  protected nudgeIsoZoom(delta: number, event?: Event): void {
    (event?.currentTarget as HTMLElement | null)?.blur();
    this.applyIsoZoom(this.isoZoom() + delta);
  }

  protected resetIsoZoom(event?: Event): void {
    (event?.currentTarget as HTMLElement | null)?.blur();
    this.applyIsoZoom(DEFAULT_ISO_ZOOM);
    this.showToast('🎥 Isometric Zoom Reset (100%)');
  }

  protected resetIsoOrbit(event?: Event): void {
    (event?.currentTarget as HTMLElement | null)?.blur();
    this.vehicle?.resetIsoOrbit();
    this.isIsoRotated.set(false);
    this.showToast('🧭 Isometric Camera Angle Reset');
  }

  private onCanvasMouseDown(e: MouseEvent): void {
    if (e.button !== 1) return;
    e.preventDefault();
    if (this.vehicle?.cameraMode !== 'isometric') return;
    this.isOrbitDragging = true;
    this.lastOrbitX = e.clientX;
    this.lastOrbitY = e.clientY;
    this.ngZone.run(() => this.isIsoOrbiting.set(true));
  }

  private onCanvasAuxClick(e: MouseEvent): void {
    if (e.button === 1) {
      e.preventDefault();
    }
  }

  private onWindowMouseMove(e: MouseEvent): void {
    if (!this.isOrbitDragging) return;
    if ((e.buttons & 4) === 0) {
      this.endOrbitDrag();
      return;
    }
    const dx = e.clientX - this.lastOrbitX;
    const dy = e.clientY - this.lastOrbitY;
    this.lastOrbitX = e.clientX;
    this.lastOrbitY = e.clientY;
    if (dx === 0 && dy === 0) return;

    this.vehicle?.rotateIsoOrbit(dx, dy);
    const rotated = this.vehicle?.isIsoOrbitRotated() ?? false;
    if (rotated !== this.isIsoRotated()) {
      this.ngZone.run(() => this.isIsoRotated.set(rotated));
    }
  }

  private onWindowMouseUp(e: MouseEvent): void {
    if (e.button === 1 || (e.buttons & 4) === 0) {
      this.endOrbitDrag();
    }
  }

  private endOrbitDrag(): void {
    if (!this.isOrbitDragging) return;
    this.isOrbitDragging = false;
    this.ngZone.run(() => this.isIsoOrbiting.set(false));
  }

  private onCanvasWheel(e: WheelEvent): void {
    if (this.vehicle?.cameraMode !== 'isometric') return;
    e.preventDefault();
    const step = -Math.sign(e.deltaY) * Math.min(0.18, Math.max(0.04, Math.abs(e.deltaY) * 0.001));
    this.ngZone.run(() => this.applyIsoZoom(this.isoZoom() + step));
  }

  private applyIsoZoom(nextZoom: number): void {
    const rounded = Math.round(THREE.MathUtils.clamp(nextZoom, MIN_ISO_ZOOM, MAX_ISO_ZOOM) * 100) / 100;
    const applied = this.vehicle?.setIsoZoom(rounded) ?? rounded;
    this.isoZoom.set(applied);
  }

  protected resetCar(): void {
    this.vehicle?.teleport(0, 62, Math.PI);
    this.showToast('↺ Respawned at Start');
  }

  protected resetProps(): void {
    this.propWorld?.resetAllProps();
    this.pinsKnocked.set(0);
    this.showToast('🎳 World Props Reset!');
  }

  protected toggleSound(): void {
    this.soundEnabled.update((s) => !s);
  }

  private showToast(msg: string): void {
    this.toastMessage.set(msg);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.toastMessage.set(null);
    }, 3000);
  }

  private getAudio(): AudioContext | null {
    if (!this.soundEnabled() || typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        this.audioCtx = new Ctx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private playHorn(): void {
    const ctx = this.getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const freq of [330, 415]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.23);
    }
  }

  private playThud(strength: number): void {
    const ctx = this.getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(45, now + 0.12);
    gain.gain.setValueAtTime(0.08 * strength, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  private playChime(type: 'discover' | 'goal' | 'strike' | 'record'): void {
    const ctx = this.getAudio();
    if (!ctx) return;
    const notes =
      type === 'goal'
        ? [523, 659, 784, 1046]
        : type === 'strike'
          ? [440, 554, 659, 880]
          : [523, 659, 784];
    notes.forEach((freq, i) => {
      const t = ctx.currentTime + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.06, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }
}
