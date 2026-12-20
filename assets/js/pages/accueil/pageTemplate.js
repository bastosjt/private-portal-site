import { BASE_THEME } from '../../config.js?v=160';
import { EXPLORER_SECTION_HTML } from '../../ui/explorer-section.js?v=159';

export const HOME_VIEW_HTML = `
  <main class="page-content home-page" data-theme="${BASE_THEME}">
    <section class="home-hero couple-ui">
      <article class="days-card hero-days" data-theme="love" aria-labelledby="days-count days-label">
        <div class="days-card-inner">
          <div class="love-hearts-field love-hearts-field--card days-story-love-hearts" id="days-story-love-hearts" aria-hidden="true"></div>
          <div class="days-card-body">
            <div class="days-card-content">
              <div class="days-story-main">
                <div class="days-stat-display">
                  <span class="days-count" id="days-count" aria-label="Nombre de jours">0</span>
                  <span class="days-stat-divider" aria-hidden="true"></span>
                  <p class="days-stat-label" id="days-label">
                    <span class="days-stat-label-unit">jours</span>
                    <span class="days-stat-label-word">ensemble</span>
                  </p>
                </div>
              </div>
              <p class="days-story-since">
                <span class="days-story-since-copy">
                  <span class="days-story-since-label">Depuis le</span>
                  <time class="days-story-since-date" id="days-since">-</time>
                </span>
              </p>
            </div>

            <div class="hero-scene">
              <div class="scene-stage">
                <div class="scene-ring scene-ring--1"></div>
                <div class="scene-ring scene-ring--2"></div>
                <div class="scene-ring scene-ring--3"></div>
                <div class="scene-heart-ripples" aria-hidden="true">
                  <span class="scene-heart-ripple love-ripple"></span>
                  <span class="scene-heart-ripple love-ripple"></span>
                  <span class="scene-heart-ripple love-ripple"></span>
                </div>
                <button type="button" class="scene-core" id="days-story-heart-trigger" aria-label="Réveiller les cœurs">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>
                  </svg>
                </button>
              </div>
            </div>
            <p class="reunion-countdown" id="reunion-countdown">
              <span class="reunion-countdown-label">On se revoit dans</span>
              <span class="reunion-countdown-units">
                <span class="reunion-unit">
                  <span class="reunion-value" data-reunion="days">–</span>
                  <span class="reunion-unit-label" data-reunion-label="days">jours</span>
                </span>
                <span class="reunion-unit">
                  <span class="reunion-value" data-reunion="hours">–</span>
                  <span class="reunion-unit-label" data-reunion-label="hours">heures</span>
                </span>
                <span class="reunion-unit">
                  <span class="reunion-value" data-reunion="minutes">–</span>
                  <span class="reunion-unit-label" data-reunion-label="minutes">min</span>
                </span>
                <span class="reunion-unit">
                  <span class="reunion-value" data-reunion="seconds">–</span>
                  <span class="reunion-unit-label" data-reunion-label="seconds">sec</span>
                </span>
              </span>
            </p>
          </div>
          <div class="days-card-glow" aria-hidden="true"></div>
        </div>
      </article>
    </section>

    <section class="home-nearby-section" aria-labelledby="home-nearby-heading">
      <article class="home-nearby-card" data-theme="${BASE_THEME}">
        <div class="home-nearby-inner is-loading" id="home-nearby-inner"></div>
        <div class="section-head home-nearby-caption">
          <div>
            <h2 id="home-nearby-heading">Autour de nous</h2>
            <p id="home-nearby-sub">Plus proches depuis vous</p>
          </div>
        </div>
      </article>
    </section>

    ${EXPLORER_SECTION_HTML}
  </main>
`;
