

// import React, { useEffect, useState, useRef } from "react";
// import axios from "axios";
// import {
//   LineChart,
//   Line,
//   XAxis,
//   YAxis,
//   Tooltip,
//   ResponsiveContainer,
// } from "recharts";
// import { FaMicrophone } from "react-icons/fa";

// function Dashboard({ goToStock, goToExpiry }) {
//   const [summary, setSummary] = useState({});
//   const [salesData, setSalesData] = useState([]);
//   const [monthName, setMonthName] = useState("");
//   const [lowStockItems, setLowStockItems] = useState([]);
//   const [showLowStock, setShowLowStock] = useState(false);

//   // 🎤 Voice states
//   const [isListening, setIsListening] = useState(false);
//   const [transcript, setTranscript] = useState("");
//   const [voiceResponse, setVoiceResponse] = "";

//   const recognitionRef = useRef(null);

//   useEffect(() => {
//     fetchDashboard();
//     initSpeech();
//   }, []);

//   const fetchDashboard = async () => {
//     const res = await axios.get("http://localhost:4000/dashboard");
//     setSummary(res.data.summary || {});
//     setSalesData(res.data.salesData || []);
//     setLowStockItems(res.data.lowStockItems || []);
//     setMonthName(res.data.monthName || "");
//   };

//   /* =========================
//      VOICE SETUP
//   ========================= */

//   const initSpeech = () => {
//     const SpeechRecognition =
//       window.SpeechRecognition || window.webkitSpeechRecognition;

//     if (!SpeechRecognition) return;

//     const recognition = new SpeechRecognition();
//     recognition.lang = "en-IN";
//     recognition.continuous = false;
//     recognition.interimResults = false;

//     recognition.onstart = () => setIsListening(true);
//     recognition.onend = () => setIsListening(false);

//     recognition.onresult = async (event) => {
//       const text = event.results[0][0].transcript;
//       setTranscript(text);

//       try {
//         const res = await axios.post(
//           "http://localhost:4000/voice/submit-stt",
//           { transcript: text }
//         );

//         const { intent, message } = res.data;

//         setVoiceResponse(message || "");

//         /* ========= HANDLE NAVIGATION ========= */

//         if (intent === "NAVIGATE_DASHBOARD")
//           window.dispatchEvent(
//             new CustomEvent("voice-nav", { detail: "dashboard" })
//           );

//         if (intent === "NAVIGATE_PRODUCTS")
//           window.dispatchEvent(
//             new CustomEvent("voice-nav", { detail: "products" })
//           );

//         if (intent === "NAVIGATE_STOCK")
//           window.dispatchEvent(
//             new CustomEvent("voice-nav", { detail: "stock" })
//           );

//         if (intent === "NAVIGATE_HISTORY")
//           window.dispatchEvent(
//             new CustomEvent("voice-nav", { detail: "history" })
//           );

//         if (intent === "NAVIGATE_EXPIRY")
//           window.dispatchEvent(
//             new CustomEvent("voice-nav", { detail: "expiry" })
//           );

//         if (intent === "NAVIGATE_ANALYTICS")
//           window.dispatchEvent(
//             new CustomEvent("voice-nav", { detail: "analytics" })
//           );

//         if (intent === "NAVIGATE_BILLING")
//           window.dispatchEvent(
//             new CustomEvent("voice-nav", { detail: "billing" })
//           );

//         /* ========= SPEAK RESPONSE ========= */

//         if ("speechSynthesis" in window && message) {
//           const utterance = new SpeechSynthesisUtterance(message);
//           utterance.lang = "en-IN";
//           window.speechSynthesis.speak(utterance);
//         }
//       } catch (err) {
//         setVoiceResponse("Server error");
//       }
//     };

//     recognitionRef.current = recognition;
//   };

//   const startVoice = () => {
//     if (!recognitionRef.current) return;
//     recognitionRef.current.start();
//   };

//   return (
//     <div className="relative min-h-screen pb-20">
//       <h2 className="text-3xl font-bold mb-8">Dashboard</h2>

//       {/* SUMMARY CARDS */}
//       <div className="grid grid-cols-5 gap-6 mb-12">
//         <Card title="Total Products" value={summary.totalProducts || 0} />
//         <Card title="Total Stock" value={summary.totalStock || 0} />
//         <Card title="Stock Sold" value={summary.totalUnitsSold || 0} />

//         <div
//           onClick={goToExpiry}
//           className="bg-white shadow-md rounded-xl p-6 cursor-pointer hover:shadow-lg transition"
//         >
//           <h4 className="text-gray-500">Expiry Items (7 Days)</h4>
//           <p className="text-3xl font-bold text-red-500">
//             {summary.expiring || 0}
//           </p>
//         </div>

//         <div
//           onClick={() => setShowLowStock(true)}
//           className="bg-white shadow-md rounded-xl p-6 cursor-pointer hover:shadow-lg transition"
//         >
//           <h4 className="text-gray-500">Low Stock Items</h4>
//           <p className="text-3xl font-bold text-orange-500">
//             {summary.lowStock || 0}
//           </p>
//         </div>
//       </div>

//       {/* GRAPH + MIC */}
//       <div className="flex gap-8 items-start">
//         <div className="bg-white rounded-xl shadow-md p-6 w-3/4">
//           <h3 className="text-lg font-semibold mb-4">
//             {monthName} Sales Analysis
//           </h3>

//           <ResponsiveContainer width="100%" height={300}>
//             <LineChart data={salesData}>
//               <XAxis dataKey="day" />
//               <YAxis />
//               <Tooltip />
//               <Line
//                 type="monotone"
//                 dataKey="revenue"
//                 stroke="#2563eb"
//                 strokeWidth={3}
//                 dot={false}
//               />
//             </LineChart>
//           </ResponsiveContainer>
//         </div>

//         {/* MIC SECTION */}
//         <div className="w-1/4 flex flex-col items-center justify-center">
//           {(transcript || voiceResponse) && (
//             <div className="mb-4 bg-white shadow-lg rounded-lg p-3 w-64 text-sm">
//               <p className="text-gray-500">You:</p>
//               <p className="font-medium mb-2">{transcript}</p>
//               <p className="text-gray-500">System:</p>
//               <p className="text-blue-600 font-semibold">{voiceResponse}</p>
//             </div>
//           )}

//           <button
//             onClick={startVoice}
//             className={`w-16 h-16 flex items-center justify-center rounded-full text-white shadow-lg transition ${
//               isListening
//                 ? "bg-red-600 animate-pulse scale-110"
//                 : "bg-blue-600 hover:bg-blue-700"
//             }`}
//           >
//             <FaMicrophone size={22} />
//           </button>
//         </div>
//       </div>
//     </div>
//   );
// }

// function Card({ title, value }) {
//   return (
//     <div className="bg-white shadow-md rounded-xl p-6">
//       <h4 className="text-gray-500">{title}</h4>
//       <p className="text-3xl font-bold text-blue-600">{value}</p>
//     </div>
//   );
// }

// export default Dashboard;



import React, { useEffect, useState, useRef } from "react";
import axios from "axios";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { FaMicrophone } from "react-icons/fa";

function Dashboard({ goToStock, goToExpiry }) {
  const [summary, setSummary] = useState({});
  const [salesData, setSalesData] = useState([]);
  const [monthName, setMonthName] = useState("");
  const [lowStockItems, setLowStockItems] = useState([]);
  const [showLowStock, setShowLowStock] = useState(false);

  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceResponse, setVoiceResponse] = useState("");

  const recognitionRef = useRef(null);

  useEffect(() => {
    fetchDashboard();
    initSpeech();
  }, []);

  const fetchDashboard = async () => {
    const res = await axios.get("http://localhost:4000/dashboard");
    setSummary(res.data.summary || {});
    setSalesData(res.data.salesData || []);
    setLowStockItems(res.data.lowStockItems || []);
    setMonthName(res.data.monthName || "");
  };

  /* =========================
     VOICE SETUP
  ========================= */

  const initSpeech = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);

    recognition.onresult = async (event) => {
      const text = event.results[0][0].transcript;
      setTranscript(text);

      try {
        const res = await axios.post(
          "http://localhost:4000/voice/submit-stt",
          { transcript: text }
        );

        const { intent, page, message } = res.data;

        setVoiceResponse(message || "");

        /* =========================
           HANDLE NAVIGATION (NEW FORMAT)
        ========================= */

        if (intent === "NAVIGATE" && page) {
          window.dispatchEvent(
            new CustomEvent("voice-nav", { detail: page })
          );
        }

        /* =========================
           HANDLE BILLING NAVIGATION WITH NAME
        ========================= */

        if (intent === "NAVIGATE" && page === "billing") {
          window.dispatchEvent(
            new CustomEvent("voice-nav", { detail: "billing" })
          );
        }

        /* =========================
           SPEAK RESPONSE
        ========================= */

        if ("speechSynthesis" in window && message) {
          const utterance = new SpeechSynthesisUtterance(message);
          utterance.lang = "en-IN";
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utterance);
        }
      } catch (err) {
        setVoiceResponse("Server error");
      }
    };

    recognitionRef.current = recognition;
  };

  const startVoice = () => {
    if (!recognitionRef.current) return;
    recognitionRef.current.start();
  };

  return (
    <div className="relative min-h-screen pb-20">
      <h2 className="text-3xl font-bold mb-8">Dashboard</h2>

      {/* SUMMARY CARDS */}
      <div className="grid grid-cols-5 gap-6 mb-12">
        <Card title="Total Products" value={summary.totalProducts || 0} />
        <Card title="Total Stock" value={summary.totalStock || 0} />
        <Card title="Stock Sold" value={summary.totalUnitsSold || 0} />

        <div
          onClick={goToExpiry}
          className="bg-white shadow-md rounded-xl p-6 cursor-pointer hover:shadow-lg transition"
        >
          <h4 className="text-gray-500">Expiry Items (7 Days)</h4>
          <p className="text-3xl font-bold text-red-500">
            {summary.expiring || 0}
          </p>
        </div>

        <div
          onClick={() => setShowLowStock(true)}
          className="bg-white shadow-md rounded-xl p-6 cursor-pointer hover:shadow-lg transition"
        >
          <h4 className="text-gray-500">Low Stock Items</h4>
          <p className="text-3xl font-bold text-orange-500">
            {summary.lowStock || 0}
          </p>
        </div>
      </div>

      {/* GRAPH + MIC */}
      <div className="flex gap-8 items-start">
        <div className="bg-white rounded-xl shadow-md p-6 w-3/4">
          <h3 className="text-lg font-semibold mb-4">
            {monthName} Sales Analysis
          </h3>

          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={salesData}>
              <XAxis dataKey="day" />
              <YAxis />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="revenue"
                stroke="#2563eb"
                strokeWidth={3}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* MIC SECTION */}
        <div className="w-1/4 flex flex-col items-center justify-center">
          {(transcript || voiceResponse) && (
            <div className="mb-4 bg-white shadow-lg rounded-lg p-3 w-64 text-sm">
              <p className="text-gray-500">You:</p>
              <p className="font-medium mb-2">{transcript}</p>
              <p className="text-gray-500">System:</p>
              <p className="text-blue-600 font-semibold">{voiceResponse}</p>
            </div>
          )}

          <button
            onClick={startVoice}
            className={`w-16 h-16 flex items-center justify-center rounded-full text-white shadow-lg transition ${
              isListening
                ? "bg-red-600 animate-pulse scale-110"
                : "bg-blue-600 hover:bg-blue-700"
            }`}
          >
            <FaMicrophone size={22} />
          </button>
        </div>
      </div>
    </div>
  );
}

function Card({ title, value }) {
  return (
    <div className="bg-white shadow-md rounded-xl p-6">
      <h4 className="text-gray-500">{title}</h4>
      <p className="text-3xl font-bold text-blue-600">{value}</p>
    </div>
  );
}

export default Dashboard;
