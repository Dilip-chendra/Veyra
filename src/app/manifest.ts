import { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Veyrai — Human AI Interviewer",
    short_name: "Veyrai",
    description: "Adaptive real-time voice, coding, and system design interviews powered by Veyrai.",
    start_url: "/",
    display: "standalone",
    background_color: "#06070d",
    theme_color: "#4f46e5",
    icons: [
      {
        src: "/android-chrome-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/android-chrome-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    screenshots: [
      {
        src: "/veyrai-preview.png",
        sizes: "1200x630",
        type: "image/png",
        form_factor: "wide",
        label: "Veyrai AI Mock Interview & Technical Practice Hub",
      },
      {
        src: "/screenshot-landing.png",
        sizes: "1024x512",
        type: "image/png",
        form_factor: "wide",
        label: "Veyrai Landing Page & Adaptive AI Experience",
      },
    ],
  };
}
