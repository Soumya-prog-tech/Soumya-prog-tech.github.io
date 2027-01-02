// All site content lives here. Edit text, add projects, reorder worlds.
// status: "public" shows the GitHub link; "private" hides code links.

window.SITE = {
  name: "Soumya Jhunjhunwala",
  github: "https://github.com/Soumya-prog-tech",
  email: "soumyajhunjhunwala@gmail.com",
  linkedin: "https://www.linkedin.com/in/soumya-jhunjhunwala-27b48923b/",

  worlds: [
    {
      id: "autonomy",
      name: "Autonomy",
      blurb: "Drones and rovers that plan, fly and work together on their own.",
      projects: [
        {
          title: "Five-drone swarm for ICUAS'26",
          text: "About 3,800 lines of multithreaded C++ across four processes that plan, assign and steer five drones in real time: a radio relay chain to a moving robot, a search for hidden markers, and turns on two chargers.",
          highlight: "Global rank 6, the only Indian team in the finals in Greece",
          tags: ["C++", "Multithreading", "Graph algorithms", "Real-time systems"],
          meta: "2026 · AerialRobotics-IITK",
          repo: "https://github.com/Soumya-prog-tech/icuas26_competition",
          page: "icuas26-swarm/",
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
          text: "A six-wheel rocker-bogie rover that carries an F450 drone, built in simulation first: custom C++ Gazebo plugins, a seeded terrain generator, and one-command tests in Docker that print PASS or FAIL. The drone takes off from the rover's deck and maps the ground to about 2 cm.",
          highlight: "₹1 lakh funding from IIT Kanpur after clearing the proof-of-concept round",
          tags: ["C++", "Python", "Docker", "Automated testing"],
          meta: "2026 · ongoing",
          status: "private"
        },
        {
          title: "Linkage synthesis",
          text: "Give the poses a part must pass through and it finds every four-bar linkage that gets it there: a closed-form sweep for four poses, exact roots for five, defect checks on every pair, behind a FastAPI solver and a live React canvas.",
          tags: ["NumPy", "SciPy", "FastAPI", "React"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/linkage_synthesis",
          demo: "https://linkage-synthesis.onrender.com/",
          page: "linkage-synthesis/",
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
          text: "Given one thermal frame from a drone, find where it is on a satellite map up to 100 km across, or say there's no match: a DINOv2 search, a fine-tuned cross-modal matcher and a calibrated gate that answers only when it pays, in TensorRT on a Jetson Orin.",
          highlight: "6th place, Inter IIT Tech Meet 15.0 (ideaForge problem statement)",
          tags: ["PyTorch", "DINOv2", "Calibrated ML", "TensorRT"],
          meta: "2026 · Inter IIT team",
          repo: "https://github.com/Soumya-prog-tech/Ideaforge-UAV-geo-localization",
          page: "thermal-geolocalization/",
          status: "public"
        },
        {
          title: "Vision-guided landing on a moving platform",
          text: "The control half of landing on a moving pad: a PX4 offboard node in ROS 2 that chases the pad with a cascaded position, velocity and acceleration PID, feeds the pad's own velocity forward, and logs every error for tuning. Tested in Gazebo.",
          tags: ["PX4", "ROS 2", "PID", "Gazebo"],
          meta: "AerialRobotics-IITK",
          repo: "https://github.com/AerialRobotics-IITK/vision-guided-landing-on-moving-platform",
          status: "public"
        },
        {
          title: "Gesture-controlled drone",
          text: "Fly a drone with your body: MediaPipe pose landmarks become gestures through joint angles, a state machine keeps the transitions safe, and a PID yaw loop keeps the drone facing you. Flown on a real F450 with a Raspberry Pi 4 and camera.",
          tags: ["MediaPipe", "ROS 2", "MAVROS", "Raspberry Pi"],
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
          text: "Five linked, brushable views over 10.5 million minute bars of Binance data: an event study of what follows big moves, rolling volatility and correlations, and tail risk under normal, stress and crash scenarios.",
          tags: ["Event study", "Tail risk", "DuckDB", "Python"],
          meta: "2026 · CS661 group project",
          repo: "https://github.com/Soumya-prog-tech/CS661",
          page: "cryptolens/",
          status: "public"
        },
        {
          title: "FinTerminal",
          text: "A real-time stock analysis and portfolio tracking dashboard.",
          tags: ["FastAPI", "React", "Docker"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/FinTerminal",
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
          text: "Matched 10M noisy records (typos, Indic scripts, about 40% with no match) to 1.7M businesses: transliteration, TF-IDF blocking, a LightGBM ranker, and mDeBERTa cross-encoders for the uncertain 8%.",
          highlight: "Amazon ML Challenge 2026: rank 325 of 90,000+ teams (top 0.4%), macro F0.5 0.9871",
          tags: ["LightGBM", "mDeBERTa", "TF-IDF blocking"],
          meta: "2026",
          repo: "https://github.com/Soumya-prog-tech/ml-challenge-2026",
          page: "entity-resolution/",
          status: "public"
        },
        {
          title: "AetherDrive",
          text: "End-to-end encrypted file storage with document chat: a gRPC AI service encrypts RAG chunks with AES-GCM before they reach Qdrant, and answers stream back with sources.",
          tags: ["FastAPI", "gRPC", "Qdrant", "RAG"],
          meta: "2025",
          repo: "https://github.com/Soumya-prog-tech/aether_drive",
          page: "aetherdrive/",
          status: "public"
        },
        {
          title: "On-device photo editing for Adobe",
          text: "A mobile photo editor with AI on the phone: depth-guided relighting, style transfer driven by a fine-tuned SmolVLM, a quantised CosXL UNet using 40% less memory, and a voice-controlled editing agent.",
          highlight: "Inter IIT Tech Meet 14.0, Adobe problem statement",
          tags: ["DepthAnything-V2", "SmolVLM", "LoRA", "Quantisation"],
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
        },
        {
          title: "The bit-in-the-middle attack",
          text: "Learning a 17-bit arbiter PUF with a hidden middle bit: hard-EM over the latent bit with a constrained 16-bit PUF prior, which removed the model's degeneracy.",
          highlight: "99.4% test accuracy on 8,000 challenge-response pairs",
          tags: ["Latent variables", "Hard EM", "Hardware security"],
          meta: "2026 · CS771, Prof. Purushottam Kar",
          status: "public"
        },
        {
          title: "Fantasy cricket team predictor",
          text: "Predicts each player's fantasy points with a stacked XGBoost, CatBoost and RidgeCV model on Cricsheet T20 data, then picks the best eleven under Dream11 rules.",
          tags: ["XGBoost", "CatBoost", "Stacking"],
          meta: "2025 · Brain and Cognitive Science Club",
          repo: "https://github.com/Soumya-prog-tech/Win-Factor-Soumya",
          status: "public"
        }
      ]
    }
  ]
};
