// import React, { useState } from "react";
// import Dashboard from "./Dashboard";
// import ProductsPage from "./ProductsPage";
// import StockPage from "./StockPage";
// import BillingPage from "./BillingPage";
// import ExpiryPage from "./ExpiryPage";
// import BillHistory from "./BillHistory";
// import AnalyticsPage from "./AnalyticsPage";

// function App() {
//   const [page, setPage] = useState("dashboard");

//   const renderPage = () => {
//     switch (page) {
//       case "dashboard":
//         return (
//          <Dashboard
//            goToStock={() => setPage("stock")}
//           goToExpiry={() => setPage("expiry")}
//              />
//            );
//       case "products":
//         return <ProductsPage />;
//       case "stock":
//         return <StockPage />;
//       case "billing":
//         return <BillingPage />;
//       case "history":            // ✅ ADDED
//         return <BillHistory />;
//       case "expiry":
//         return <ExpiryPage />;
//       case "analytics":
//          return <AnalyticsPage />;

//       default:
//         return <Dashboard goToStock={() => setPage("stock")} />;
//     }
//   };

//   return (
//     <div className="flex min-h-screen bg-gray-100">

//       {/* Sidebar */}
//       <div className="bg-blue-700 text-white w-64 p-6 shadow-lg relative">
//         <h1 className="text-3xl font-bold mb-10 tracking-wide">
//           SGMS
//         </h1>

//         <ul className="space-y-3 text-lg">

//           <li
//             onClick={() => setPage("dashboard")}
//             className={`cursor-pointer p-3 rounded-lg transition ${
//               page === "dashboard"
//                 ? "bg-blue-900"
//                 : "hover:bg-blue-600"
//             }`}
//           >
//             Dashboard
//           </li>

//           <li
//             onClick={() => setPage("products")}
//             className={`cursor-pointer p-3 rounded-lg transition ${
//               page === "products"
//                 ? "bg-blue-900"
//                 : "hover:bg-blue-600"
//             }`}
//           >
//             Products
//           </li>

//           <li
//             onClick={() => setPage("stock")}
//             className={`cursor-pointer p-3 rounded-lg transition ${
//               page === "stock"
//                 ? "bg-blue-900"
//                 : "hover:bg-blue-600"
//             }`}
//           >
//             Stock
//           </li>

//           <li
//             onClick={() => setPage("billing")}
//             className={`cursor-pointer p-3 rounded-lg transition ${
//               page === "billing"
//                 ? "bg-blue-900"
//                 : "hover:bg-blue-600"
//             }`}
//           >
//             Generate Bill
//           </li>

//           <li
//             onClick={() => setPage("history")}
//             className={`cursor-pointer p-3 rounded-lg transition ${
//               page === "history"
//                 ? "bg-blue-900"
//                 : "hover:bg-blue-600"
//             }`}
//           >
//             History
//           </li>

//           <li
//             onClick={() => setPage("expiry")}
//             className={`cursor-pointer p-3 rounded-lg transition ${
//               page === "expiry"
//                 ? "bg-blue-900"
//                 : "hover:bg-blue-600"
//             }`}
//           >
//             Expiry Tracking
//           </li>

//           <li
//               onClick={() => setPage("analytics")}
//               className={`cursor-pointer p-3 rounded-lg transition ${
//                 page === "analytics"
//                   ? "bg-blue-900"
//                   : "hover:bg-blue-600"
//               }`}
//             >
//               Analytics
//             </li>

//         </ul>

//         <div className="absolute bottom-6 left-6 text-sm opacity-70">
//           Smart Grocery System
//         </div>
//       </div>

//       {/* Main Content */}
//       <div className="flex-1 p-10">
//         {renderPage()}
//       </div>

//     </div>
//   );
// }

// export default App;



import React, { useState, useEffect } from "react";
import Dashboard from "./Dashboard";
import ProductsPage from "./ProductsPage";
import StockPage from "./StockPage";
import BillingPage from "./BillingPage";
import ExpiryPage from "./ExpiryPage";
import BillHistory from "./BillHistory";
import AnalyticsPage from "./AnalyticsPage";

function App() {
  const [page, setPage] = useState("dashboard");

  /* =========================
     VOICE NAVIGATION LISTENER
  ========================= */
  useEffect(() => {
    const handler = (e) => {
      setPage(e.detail);
    };

    window.addEventListener("voice-nav", handler);

    return () => {
      window.removeEventListener("voice-nav", handler);
    };
  }, []);

  const renderPage = () => {
    switch (page) {
      case "dashboard":
        return (
          <Dashboard
            goToStock={() => setPage("stock")}
            goToExpiry={() => setPage("expiry")}
          />
        );
      case "products":
        return <ProductsPage />;
      case "stock":
        return <StockPage />;
      case "billing":
        return <BillingPage />;
      case "history":
        return <BillHistory />;
      case "expiry":
        return <ExpiryPage />;
      case "analytics":
        return <AnalyticsPage />;
      default:
        return <Dashboard />;
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-100">
      {/* Sidebar */}
      <div className="bg-blue-700 text-white w-64 p-6 shadow-lg">
        <h1 className="text-3xl font-bold mb-10">SGMS</h1>

        <ul className="space-y-3 text-lg">
          <li onClick={() => setPage("dashboard")} className="cursor-pointer hover:bg-blue-600 p-3 rounded">
            Dashboard
          </li>
          <li onClick={() => setPage("products")} className="cursor-pointer hover:bg-blue-600 p-3 rounded">
            Products
          </li>
          <li onClick={() => setPage("stock")} className="cursor-pointer hover:bg-blue-600 p-3 rounded">
            Stock
          </li>
          <li onClick={() => setPage("billing")} className="cursor-pointer hover:bg-blue-600 p-3 rounded">
            Generate Bill
          </li>
          <li onClick={() => setPage("history")} className="cursor-pointer hover:bg-blue-600 p-3 rounded">
            History
          </li>
          <li onClick={() => setPage("expiry")} className="cursor-pointer hover:bg-blue-600 p-3 rounded">
            Expiry Tracking
          </li>
          <li onClick={() => setPage("analytics")} className="cursor-pointer hover:bg-blue-600 p-3 rounded">
            Analytics
          </li>
        </ul>
      </div>

      {/* Main Content */}
      <div className="flex-1 p-10">{renderPage()}</div>
    </div>
  );
}

export default App;



