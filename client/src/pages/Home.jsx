import "./Home.css";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { FaUserShield, FaUserAlt, FaArrowRight } from "react-icons/fa";
import { MdSecurity } from "react-icons/md";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: "easeOut" } },
};

const staggerContainer = {
  hidden: {},
  show: { transition: { staggerChildren: 0.12 } },
};

const FEATURES = [
  {
    icon: "🚨",
    title: "One Touch SOS",
    description: "Trigger an instant alert with your live location, sent to police and your emergency contacts.",
  },
  {
    icon: "📍",
    title: "Live Tracking",
    description: "Police see your real-time location on a map for as long as your SOS alert stays active.",
  },
  {
    icon: "🤖",
    title: "AI Assistant",
    description: "Ask the built-in safety assistant how to use the app or for general safety guidance.",
  },
  {
    icon: "🎙️",
    title: "Voice & Weapon Detection",
    description: "Upload an audio clip or photo for real Whisper transcription and YOLOv8 object detection.",
  },
  {
    icon: "👨‍👩‍👧",
    title: "Family & Senior Safety",
    description: "Set a safe zone for a child or elderly family member and get alerted if they leave it.",
  },
  {
    icon: "🔍",
    title: "Missing Persons",
    description: "File or browse missing-person reports with photos and last-seen details in your community.",
  },
  {
    icon: "🌙",
    title: "Night Safety Intelligence",
    description: "See a live risk score for your area based on real past SOS alerts and time of day.",
  },
  {
    icon: "📞",
    title: "Emergency Contacts",
    description: "Saved contacts get a text with your live location automatically when you trigger an SOS.",
  },
];

function Home() {
  const navigate = useNavigate();

  return (
    <div className="home-container">

      <div className="overlay">

        <motion.div
          className="hero"
          initial={{ opacity: 0, y: -30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
        >

          <MdSecurity className="hero-icon" />

          <h1>Guardian AI</h1>

          <h2>AI Powered Women Safety Platform</h2>

          <p>
            Protect • Detect • Respond
          </p>

        </motion.div>

        <motion.div
          className="role-container"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.3 }}
        >

          <motion.div
            className="role-card"
            variants={fadeUp}
            whileHover={{ y: -8, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate("/citizen/login")}
          >
            <FaUserAlt className="role-icon" />

            <h2>Citizen</h2>

            <p>
              Access SOS, AI Assistant, Live Tracking, Emergency Contacts,
              Family & Senior Safety, Missing Persons and Night Safety.
            </p>

            <button>
              Continue <FaArrowRight />
            </button>

          </motion.div>

          <motion.div
            className="role-card"
            variants={fadeUp}
            whileHover={{ y: -8, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => navigate("/police/login")}
          >

            <FaUserShield className="role-icon" />

            <h2>Police</h2>

            <p>
              Monitor SOS alerts, View Live Maps,
              Respond to emergencies and manage cases.
            </p>

            <button>
              Continue <FaArrowRight />
            </button>

          </motion.div>

        </motion.div>

        <motion.div
          className="features"
          variants={staggerContainer}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >

          {FEATURES.map((feature) => (
            <motion.div
              className="feature-card"
              key={feature.title}
              variants={fadeUp}
              whileHover={{ y: -6, scale: 1.03 }}
            >
              <span className="feature-icon">{feature.icon}</span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </motion.div>
          ))}

        </motion.div>

        <motion.footer
          className="home-footer"
          variants={fadeUp}
          initial="hidden"
          whileInView="show"
          viewport={{ once: true, amount: 0.2 }}
        >

          <h3>In an emergency, don't wait for the app — call for help directly</h3>

          <div className="emergency-numbers">

            <div><strong>112</strong><span>India — All-in-one Emergency</span></div>

            <div><strong>100</strong><span>Police</span></div>

            <div><strong>108</strong><span>Ambulance</span></div>

            <div><strong>1091</strong><span>Women's Helpline</span></div>

            <div><strong>1098</strong><span>Child Helpline</span></div>

            <div><strong>911</strong><span>US / Canada Emergency</span></div>

          </div>

          <p className="footer-note">© {new Date().getFullYear()} Guardian AI. Not a replacement for official emergency services.</p>

        </motion.footer>

      </div>

    </div>
  );
}

export default Home;