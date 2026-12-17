# 10 — Design System, Brand Assets & UI Requirements

## 1. Visual Identity & Design Rules (Strict)
- **Palette**: Dark obsidian background (`#06070d` / `#0b0d17`), crisp off-white/slate body text, signature warm gold accent (`#FFE57F`) with subtle italic emphasis on key hero words (established by homepage & approved by external professionals; follow Joanna Stoffregen's editorial restraint).
- **Typography**: Preserve Veyrai's existing font stack and typing headline animation (`HeroExperience.tsx`). Never replace with generic SaaS sans-serif template styling.
- **No AI Slop**: Avoid repetitive generic card grids, unmotivated neon gradients, floating decorative pills, fake ratings, or overlapping widgets. Keep English simple, natural, and jargon-free so non-technical founders/educators immediately understand every page.

## 2. Technology Supporter Cards (`Supported by`) — ALREADY LIVE (`7597ed6`)
- Component: `src/components/trust/StartupProgramSupporters.tsx` (+ CSS rules in `src/app/globals.css`).
- Retains exact **5 providers**: **LiveKit**, **MongoDB**, **Yandex Cloud**, **Cartesia**, **Backblaze**.
- Local assets (`public/ecosystem/`): `livekit.png`, `mongodb.png` / `mongodb-dark.png`, `yandex-cloud.png`, `cartesia.png` / `cartesia-icon.png`, `backblaze.png`.
- Rules:
  - Heading MUST be exactly **Supported by** (never *"Supported through Global Startup Programs"*).
  - Neutral description — NEVER claim investment, official partnership, or product endorsement.
  - Logo MUST sit centered above each company name (`object-contain`, zero distortion/clipping) inside container-responsive grids (`3` cols wide, `2` cols medium/sidebar, `1` col narrow).
- **AI Model Badges** (`/login`, `/signup`, `AIProviderLogo.tsx`, `AIProviderStack.tsx`): Keep circular `openai`, `claude`, `qwen`, `mistral`, `gemini`, `deepseek`, `sarvam` logos clean and unclipped.

## 3. Completed Solution Page Hero Artworks — ALREADY LIVE (`f00e9fb`)
Located in `public/images/solutions/`:
- `universities.webp` -> `/solutions/education` (Universities & Colleges)
- `coaching-academies.webp` -> `/solutions/training` (Coaching & Training Academies)
- `recruitment-staffing.webp` -> `/solutions/recruitment` (Recruitment & Staffing)
- `enterprise-engineering.webp` -> `/solutions/enterprise` (Enterprise Engineering)
- Also `public/images/studio/veyrai-studio-intelligence{,-md,-sm}.webp` -> `/white-label` (Your Studio).

## 4. Remaining Hero Visual Integrations (FOR CODEX)
The Founder wants the exact same high-craft left-typography / right-artwork editorial layout extended to 5 more categories once the exact approved image files are provided/confirmed by the Founder:
1. **Partners & Resellers** -> `/partners` (`src/app/partners/page.tsx` via `CommercialPageLayout.tsx`)
2. **Individual Practice Hub** -> Confirm with Founder exact route(s): `/practice` and/or `/ai-mock-interview` / `/ai-interview-practice`
3. **AI Voice Interviews** -> `/voice-ai-interviewer` and/or `/ai-interview`
4. **Coding & System Design** -> `/coding-interview`, `/system-design-interview` (and check `/coding` / `/system-design` interactive tools!)
5. **Online Compilers & Developer Tools** -> `/tools` (`src/app/tools/page.tsx`) — **MANDATORY RULE**: ONLY use a **language-independent** visual depicting multi-language cloud compilers (Python, C, C++, Java, JS, etc.); DO NOT use any older single-language compiler image!

### Layout Pattern Used on Approved Pages (`CommercialPageLayout.tsx`)
- **Desktop**: 12-col editorial grid (`lg:grid-cols-12`) — Left column holds eyebrow, uppercase display headline with gold italic accent, plain-English subheadline, primary + secondary CTA buttons; Right column blends bespoke `.webp` artwork cleanly into `#06070d` (subtle edge vignette / no awkward thick rectangular card frames, `object-cover` preserving proportions, eager priority load, zero clipping, `0px` horizontal overflow across `320px..3840px`).
- **Mobile**: Artwork stacks cleanly below CTAs or fits viewport without pushing CTAs off-screen.
- **Asset Optimization**: Convert supplied JPG/PNG uploads into compressed `.webp` files in `public/images/...` (with responsive/eager loading matching `f00e9fb`) so mobile & desktop LCP stay fast without inflating the executable Cloudflare Worker bundle (`ASSETS` static serving handles `public/`).
