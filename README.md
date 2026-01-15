# Phantom Link - Bus Route 55 Visualization

A real-time visualization of London Bus Route 55, featuring smooth position interpolation ("Phantom Link") to estimate bus locations between data updates. Built with SvelteKit, MapLibre GL JS, and the TfL Unified API.

![Project Preview](https://via.placeholder.com/800x400?text=Bus+Visualization+Preview)

## 🌟 Features

- **Real-Time Tracking**: LIVE data from Transport for London (TfL) for Route 55.
- **Smooth Interpolation**: Uses Catmull-Rom splines to estimate and animate bus positions between API updates, creating a fluid "phantom" movement effect.
- **Dual Direction Support**:
  - 🔵 **Walthamstow Central**: Visualized in accessible Blue.
  - 🟠 **Oxford Circus**: Visualized in accessible Amber.
- **Interactive UI**:
  - Filter buses by direction.
  - Custom SVG directional arrows.
  - Dark mode map style (MapTiler/Carto Dark Matter).
- **Accessibility First**: High-contrast, colorblind-friendly color scheme.

## 🛠️ Technology Stack

- **Framework**: [SvelteKit](https://kit.svelte.dev/) (Svelte 5)
- **Map Engine**: [MapLibre GL JS](https://maplibre.org/)
- **Data Source**: [TfL Unified API](https://api-portal.tfl.gov.uk/)
- **Language**: TypeScript
- **Build Tool**: Vite

## 🚀 Getting Started

### Prerequisites

- Node.js (v18+ recommended)
- A TfL API Key (Register for free at the [TfL API Portal](https://api-portal.tfl.gov.uk/))

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/fxxii/tfl-bus-route.git
   cd tfl-bus-route
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Environment Variables**
   Create a `.env` file in the root directory and add your TfL credentials:
   ```env
   TFL_APP_ID=your_tfl_app_id
   TFL_APP_KEY=your_tfl_app_key
   ```

4. **Run Development Server**
   ```bash
   npm run dev
   ```

5. **Open in Browser**
   Navigate to `http://localhost:5173`.

## 🔒 Deployment

This project is ready for deployment on **Vercel** or **Netlify**.

> **Security Note**: The `.env` file is ignored by git. When deploying, ensure you add `TFL_APP_ID` and `TFL_APP_KEY` to your deployment platform's Environment Variables settings.

## 📝 License

This project is licensed under the MIT License.
