# Tfl Bus Tracker - Multi-Route Bus Visualization

A real-time visualization of **any Transport for London (TfL) bus route**, utilizing smooth spline interpolation to estimate bus locations between data updates. Built with SvelteKit, MapLibre GL JS, and the TfL Unified API.

## 🌟 Features

- **Multi-Route Support**: Track *any* TfL bus route (e.g., 55, 73, 38) simply by searching.
- **Floating Search Interface**: Seamlessly switch routes with a sleek overlay search panel directly on the map.
- **Dynamic Routing**: URL-based routing (`/bus/[route]`) allows deep linking to any specific route.
- **Home Page Map**: Features a live, animated background map on the landing page for an immersive entry.
- **Real-Time Tracking**: LIVE data from TfL Unified API with 15s polling.
- **Smooth Interpolation**: "Phantom Link" logic uses Catmull-Rom splines to animate phantom bus movements between static API updates.
- **Smart Direction Logic**: Automatically detects "Outbound" vs "Inbound" stops and assigns accessible colors (Blue/Amber).

## 🛠️ Technology Stack

- **Framework**: [SvelteKit](https://kit.svelte.dev/) (Svelte 5)
- **Map Engine**: [MapLibre GL JS](https://maplibre.org/)
- **Data Source**: [TfL Unified API](https://api-portal.tfl.gov.uk/)
- **Styling**: Modern CSS with Glassmorphism
- **Language**: TypeScript

## 🚀 Feasibility & Limits

- **Rate Limits**: The app is designed to work within the TfL Free Tier (500 requests/min).
- **Capacity**: Can support ~125 concurrent unique routes (tracking ~3,000 active buses) simultaneously thanks to server-side caching (`max-age=10s`).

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
   Create a `.env` file in the root directory:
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

This project is tailored for **Vercel** or **Netlify**. Ensure `TFL_APP_ID` and `TFL_APP_KEY` are set in your deployment environment variables.

## 📝 License

This project is licensed under the MIT License.


