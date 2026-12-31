// All site content lives here. Edit text, add projects, reorder worlds.
// status: "public" shows the GitHub link; "private" hides code links.

window.SITE = {
  name: "Soumya Jhunjhunwala",
  github: "https://github.com/Soumya-prog-tech",
  email: "you@example.com", // TODO: your public email

  worlds: [
    {
      id: "autonomy",
      name: "Autonomy",
      blurb: "Drones and rovers that plan, fly and work together on their own.",
      projects: [
        {
          title: "Five-drone swarm for ICUAS'26",
          text: "Five drones survey a 100 m urban block, find ArUco markers on buildings and keep a radio relay chain to a moving ground robot.",
          highlight: "Global rank 6, the only Indian team in the finals in Greece",
          tags: ["ROS 2", "Path planning", "Swarms"],
          meta: "2025 · AerialRobotics-IITK",
          repo: "https://github.com/Soumya-prog-tech/icuas26_competition",
          status: "public"
        },
        {
          title: "Drone racing for ICUAS'27",
          text: "A time-optimal trajectory through race gates, flown by an NMPC and INDI controller, tuned to stay clean when the position arrives late.",
          tags: ["NMPC", "INDI", "CasADi", "acados"],
          meta: "2026 · ongoing",
          status: "private"
        },
        {
          title: "HitKarni: a rover that carries a drone",
          text: "A six-wheel rocker-bogie rover in Gazebo carrying an F450 drone that maps the terrain and lands back on the rover's deck.",
          tags: ["ROS 2", "Gazebo", "ArduPilot"],
          meta: "2026 · ongoing",
          status: "private"
        },
        {
          title: "Linkage synthesis",
          text: "An interactive tool that designs four-bar linkages to pass through points you drag on a canvas.",
          tags: ["NumPy", "SciPy", "FastAPI"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/linkage_synthesis",
          demo: "https://linkage-synthesis.onrender.com/",
          status: "public"
        }
      ]
    },
    {
      id: "perception",
      name: "Perception",
      blurb: "Working out where you are, and what is around you, from what a camera sees.",
      projects: [
        {
          title: "Thermal UAV geo-localisation",
          text: "Given one thermal frame from a drone, find where it is on a 100 × 100 km satellite map, or say there's no match. Runs on a Jetson Orin.",
          highlight: "Inter IIT Tech Meet 15.0, ideaForge problem statement",
          tags: ["DINOv2", "TensorRT", "PnP", "Jetson"],
          meta: "2026 · Inter IIT team",
          repo: "https://github.com/Soumya-prog-tech/Ideaforge-UAV-geo-localization",
          status: "public"
        },
        {
          title: "Vision-guided landing on a moving platform",
          text: "A drone tracks a moving pad with its camera and lands on it. TODO: one line on your part.",
          tags: ["Computer vision", "Control"],
          meta: "AerialRobotics-IITK",
          repo: "https://github.com/AerialRobotics-IITK/vision-guided-landing-on-moving-platform",
          status: "public"
        },
        {
          title: "Gesture-controlled drone",
          text: "Fly a drone with hand gestures seen by a camera. TODO: one line on your part.",
          tags: ["Computer vision", "C++"],
          meta: "AerialRobotics-IITK",
          repo: "https://github.com/AerialRobotics-IITK/gesture-controlled-drone",
          status: "public"
        }
      ]
    },
    {
      id: "quant",
      name: "Quant",
      blurb: "Market data you can trust first, then research and strategies on top of it.",
      projects: [
        {
          title: "RupeeQuant",
          text: "A point-in-time research platform for Indian equities: every NSE price since 2010, the delisted shares included, as it was known on each day. A C++ backtester is next.",
          highlight: "No look-ahead: every number traces to one line of one NSE file",
          tags: ["Python", "C++", "Data engineering"],
          meta: "2026 · ongoing",
          status: "private"
        },
        {
          title: "CryptoLens",
          text: "Five linked, brushable views over five years of minute-level data for BTC, ETH, BNB, SOL and XRP.",
          tags: ["React", "D3", "DuckDB", "FastAPI"],
          meta: "2026 · CS661 group project",
          repo: "https://github.com/Soumya-prog-tech/CS661",
          status: "public"
        },
        {
          title: "FinTerminal",
          text: "A real-time stock analysis and portfolio tracking dashboard.",
          tags: ["FastAPI", "React", "Docker"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/FinTerminal",
          status: "public"
        },
        {
          title: "Forecasting stock volatility",
          text: "Models that forecast how much a stock will move. TODO: one line on the method and result.",
          tags: ["Time series", "Python"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/Forecasting-stock-volatiltiy-",
          status: "public"
        }
      ]
    },
    {
      id: "ai-systems",
      name: "AI Systems",
      blurb: "Machine learning that ships: matching, retrieval, agents and voice.",
      projects: [
        {
          title: "Business entity resolution",
          text: "Matching the same business across noisy records, with typos, abbreviations, Indic scripts and differently written addresses.",
          highlight: "Amazon ML Challenge 2026",
          tags: ["Blocking", "Record linkage", "Python"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/ml-challenge-2026",
          status: "public"
        },
        {
          title: "AetherDrive",
          text: "End-to-end encrypted file storage with document chat: retrieval over encrypted chunks and answers with sources.",
          tags: ["FastAPI", "Qdrant", "RAG", "AES-GCM"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/aether_drive",
          status: "public"
        },
        {
          title: "Agentic AI for Adobe",
          text: "An agent pipeline built for Adobe's problem statement at Inter IIT. TODO: one line on what it does.",
          tags: ["Agents", "LLMs"],
          meta: "2025 · Inter IIT team",
          status: "private"
        },
        {
          title: "Offline voice control",
          text: "Press a hotkey and speak: the laptop types what you said or runs the command you meant, with speech-to-text fully on the device.",
          tags: ["Whisper", "Python", "Linux"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/laptop-voice-control",
          status: "public"
        }
      ]
    }
  ]
};
