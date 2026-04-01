import React, { useEffect, useState } from "react";
import axios from "axios";
import { FaMicrophone } from "react-icons/fa";

function BillingPage({ prefillName }) {
  const [products, setProducts] = useState([]);
  const [billItems, setBillItems] = useState([]);
  const [search, setSearch] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [voiceMessage, setVoiceMessage] = useState("");

  const [customer, setCustomer] = useState({
    name: "",
    phone: "",
  });

  /* =========================
     PREFILL NAME FROM VOICE
  ========================= */

  useEffect(() => {
    if (prefillName) {
      setCustomer((prev) => ({
        ...prev,
        name: prefillName,
      }));
    }
  }, [prefillName]);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    const res = await axios.get("http://localhost:4000/products");
    setProducts(res.data.products || []);
  };

  /* =========================
     BILL LOGIC
  ========================= */

  const addToBill = (product, qty = 1) => {
    const existing = billItems.find(
      (item) => item.productId === product._id
    );

    if (existing) {
      updateQuantity(product._id, existing.quantity + qty);
    } else {
      setBillItems((prev) => [
        ...prev,
        {
          productId: product._id,
          productName: product.name,
          price: product.price,
          quantity: qty,
          total: product.price * qty,
        },
      ]);
    }
  };

  const updateQuantity = (productId, newQty) => {
    if (newQty <= 0) return;

    setBillItems((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? {
              ...item,
              quantity: newQty,
              total: newQty * item.price,
            }
          : item
      )
    );
  };

  const removeItem = (productId) => {
    setBillItems((prev) =>
      prev.filter((item) => item.productId !== productId)
    );
  };

  const getTotal = () =>
    billItems.reduce((sum, item) => sum + item.total, 0);

  /* =========================
     SAVE BILL
  ========================= */

  const saveBill = async () => {
    if (!customer.name || !customer.phone)
      return alert("Enter customer details");

    if (!billItems.length)
      return alert("Add at least one product");

    try {
      const res = await axios.post(
        "http://localhost:4000/billing/save",
        {
          customerName: customer.name,
          phoneNumber: customer.phone,
          items: billItems,
        }
      );

      alert(res.data.message);
      window.location.reload();
    } catch (err) {
      alert(err.response?.data?.message || "Save failed");
    }
  };

  /* =========================
     VOICE BILLING (SMART)
  ========================= */

  const startVoice = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition)
      return alert("Speech not supported");

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.start();

    setIsListening(true);

    recognition.onresult = async (event) => {
      const transcript = event.results[0][0].transcript;
      setIsListening(false);

      try {
        const res = await axios.post(
          "http://localhost:4000/voice/submit-stt",
          { transcript }
        );

        const { intent, entities, message } = res.data;

        setVoiceMessage(message || "");

        /* =========================
           ADD PRODUCT BY VOICE
        ========================= */

        if (intent === "ADD_TO_BILL" && entities) {
          const { productName, quantity } = entities;

          const found = products.find((p) =>
            p.name.toLowerCase().includes(productName.toLowerCase())
          );

          if (found) {
            addToBill(found, quantity || 1);
          }
        }

        /* =========================
           CLOSE BILL
        ========================= */

        if (intent === "CLOSE_BILL") {
          saveBill();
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
      } catch {
        setVoiceMessage("Voice error");
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };
  };

  /* =========================
     FILTER
  ========================= */

  const filteredProducts =
    search.trim() === ""
      ? []
      : products.filter(
          (p) =>
            p.name.toLowerCase().includes(search.toLowerCase()) ||
            p.brand?.toLowerCase().includes(search.toLowerCase())
        );

  return (
    <div>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">Generate Bill</h2>

        <button
          onClick={startVoice}
          className={`w-14 h-14 flex items-center justify-center rounded-full text-white ${
            isListening ? "bg-red-600" : "bg-blue-600"
          }`}
        >
          <FaMicrophone size={20} />
        </button>
      </div>

      {voiceMessage && (
        <div className="mb-4 text-blue-600 font-semibold">
          {voiceMessage}
        </div>
      )}

      {/* Customer */}
      <div className="bg-white p-4 rounded shadow mb-6 flex gap-4">
        <input
          placeholder="Customer Name"
          className="border p-2 rounded w-1/2"
          value={customer.name}
          onChange={(e) =>
            setCustomer({ ...customer, name: e.target.value })
          }
        />
        <input
          placeholder="Phone"
          className="border p-2 rounded w-1/2"
          value={customer.phone}
          onChange={(e) =>
            setCustomer({ ...customer, phone: e.target.value })
          }
        />
      </div>

      {/* Search */}
      <input
        placeholder="Search product..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="border p-2 mb-4 w-full rounded"
      />

      {/* Product Grid */}
      {search.trim() !== "" && (
        <div className="grid grid-cols-4 gap-4 mb-6">
          {filteredProducts.map((p) => (
            <button
              key={p._id}
              onClick={() => addToBill(p)}
              className="bg-blue-100 p-3 rounded hover:bg-blue-200"
            >
              {p.name}
              <div className="text-sm text-gray-600">₹{p.price}</div>
            </button>
          ))}
        </div>
      )}

      {/* Receipt */}
      <div id="receipt" className="bg-white p-4 rounded shadow">
        <h2 className="text-center text-xl font-bold">SGMS Store</h2>

        <p>
          Customer: {customer.name}
          <br />
          Phone: {customer.phone}
        </p>

        <table className="w-full mt-4">
          <thead>
            <tr>
              <th>Product</th>
              <th>Qty (kg)</th>
              <th>Price (₹/kg)</th>
              <th>Total</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {billItems.map((item) => (
              <tr key={item.productId}>
                <td>{item.productName}</td>
                <td>
                  <input
                    type="number"
                    step="0.01"
                    value={item.quantity}
                    onChange={(e) =>
                      updateQuantity(
                        item.productId,
                        Number(e.target.value)
                      )
                    }
                    className="w-16 border rounded p-1"
                  />
                </td>
                <td>₹{item.price}</td>
                <td>₹{item.total}</td>
                <td>
                  <button
                    onClick={() => removeItem(item.productId)}
                    className="text-red-600 font-bold"
                  >
                    X
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-right mt-4 text-xl font-bold">
          Total: ₹{getTotal()}
        </div>
      </div>

      <div className="mt-6 flex justify-end gap-4">
        <button
          onClick={saveBill}
          className="bg-green-600 text-white px-4 py-2 rounded"
        >
          Save Bill
        </button>
      </div>
    </div>
  );
}

export default BillingPage;




// import React, { useEffect, useState } from "react";
// import axios from "axios";
// import { FaMicrophone } from "react-icons/fa";

// function BillingPage({ prefillName }) {
//   const [products, setProducts] = useState([]);
//   const [billItems, setBillItems] = useState([]);
//   const [search, setSearch] = useState("");
//   const [isListening, setIsListening] = useState(false);

//   const [customer, setCustomer] = useState({
//     name: "",
//     phone: "",
//   });

//   /* ===========================
//      PREFILL CUSTOMER NAME
//   ============================ */

//   useEffect(() => {
//     if (prefillName) {
//       setCustomer((prev) => ({
//         ...prev,
//         name: prefillName,
//       }));
//     }
//   }, [prefillName]);

//   useEffect(() => {
//     fetchProducts();
//   }, []);

//   const fetchProducts = async () => {
//     const res = await axios.get("http://localhost:4000/products");
//     setProducts(res.data);
//   };

//   /* ===========================
//      ADD TO BILL
//   ============================ */

//   const addToBill = (product) => {
//     const existing = billItems.find(
//       (item) => item.productId === product._id
//     );

//     if (existing) {
//       updateQuantity(product._id, existing.quantity + 1);
//     } else {
//       setBillItems([
//         ...billItems,
//         {
//           productId: product._id,
//           productName: product.name,
//           price: product.price,
//           quantity: 1,
//           total: product.price,
//         },
//       ]);
//     }
//   };

//   const updateQuantity = (productId, newQty) => {
//     if (newQty <= 0) return;

//     setBillItems(
//       billItems.map((item) =>
//         item.productId === productId
//           ? {
//               ...item,
//               quantity: newQty,
//               total: newQty * item.price,
//             }
//           : item
//       )
//     );
//   };

//   const removeItem = (productId) => {
//     setBillItems(
//       billItems.filter((item) => item.productId !== productId)
//     );
//   };

//   const getTotal = () =>
//     billItems.reduce((sum, item) => sum + item.total, 0);

//   /* ===========================
//      SAVE BILL
//   ============================ */

//   const saveBill = async () => {
//     if (!customer.name || !customer.phone)
//       return alert("Enter customer details");

//     if (!billItems.length)
//       return alert("Add at least one product");

//     try {
//       const res = await axios.post(
//         "http://localhost:4000/billing/save",
//         {
//           customerName: customer.name,
//           phoneNumber: customer.phone,
//           items: billItems,
//         }
//       );

//       alert(res.data.message);
//       window.location.reload();
//     } catch (err) {
//       alert(err.response?.data?.message || "Save failed");
//     }
//   };

//   /* ===========================
//      PRINT RECEIPT
//   ============================ */

//   const printReceipt = () => {
//     const content =
//       document.getElementById("receipt").innerHTML;

//     const newWindow = window.open("", "", "width=600,height=600");

//     newWindow.document.write(`
//       <html>
//         <head>
//           <title>Receipt</title>
//           <style>
//             body { font-family: Arial; padding: 20px; }
//             h2 { text-align: center; }
//             table { width: 100%; border-collapse: collapse; margin-top: 15px; }
//             th, td { border-bottom: 1px solid #ccc; padding: 8px; text-align:left; }
//             .total { text-align: right; font-weight: bold; margin-top: 15px; }
//           </style>
//         </head>
//         <body>
//           ${content}
//         </body>
//       </html>
//     `);

//     newWindow.document.close();
//     newWindow.print();
//   };

//   /* ===========================
//      VOICE BILLING
//   ============================ */

//   const startVoice = () => {
//     const SpeechRecognition =
//       window.SpeechRecognition ||
//       window.webkitSpeechRecognition;

//     if (!SpeechRecognition)
//       return alert("Speech not supported");

//     const recognition = new SpeechRecognition();
//     recognition.lang = "en-IN";
//     recognition.start();

//     setIsListening(true);

//     recognition.onresult = async (event) => {
//       const transcript =
//         event.results[0][0].transcript;

//       setIsListening(false);

//       try {
//         const res = await axios.post(
//           "http://localhost:4000/voice/submit-stt",
//           { transcript }
//         );

//         alert(res.data.message);

//         if (res.data.intent === "CLOSE_BILL") {
//           window.location.reload();
//         }
//       } catch {
//         alert("Voice error");
//       }
//     };

//     recognition.onerror = () => {
//       setIsListening(false);
//     };
//   };

//   /* ===========================
//      FILTERED PRODUCTS
//   ============================ */

//   const filteredProducts =
//     search.trim() === ""
//       ? []
//       : products.filter(
//           (p) =>
//             p.name
//               .toLowerCase()
//               .includes(search.toLowerCase()) ||
//             p.brand
//               ?.toLowerCase()
//               .includes(search.toLowerCase())
//         );

//   return (
//     <div>
//       {/* Header + Mic */}
//       <div className="flex justify-between items-center mb-6">
//         <h2 className="text-2xl font-bold">
//           Generate Bill
//         </h2>

//         <button
//           onClick={startVoice}
//           className={`w-14 h-14 flex items-center justify-center rounded-full text-white ${
//             isListening
//               ? "bg-red-600"
//               : "bg-blue-600"
//           }`}
//         >
//           <FaMicrophone size={20} />
//         </button>
//       </div>

//       {/* Customer Section */}
//       <div className="bg-white p-4 rounded shadow mb-6 flex gap-4">
//         <input
//           placeholder="Customer Name"
//           className="border p-2 rounded w-1/2"
//           value={customer.name}
//           onChange={(e) =>
//             setCustomer({
//               ...customer,
//               name: e.target.value,
//             })
//           }
//         />
//         <input
//           placeholder="Phone"
//           className="border p-2 rounded w-1/2"
//           value={customer.phone}
//           onChange={(e) =>
//             setCustomer({
//               ...customer,
//               phone: e.target.value,
//             })
//           }
//         />
//       </div>

//       {/* Search */}
//       <input
//         placeholder="Search product..."
//         value={search}
//         onChange={(e) => setSearch(e.target.value)}
//         className="border p-2 mb-4 w-full rounded"
//       />

//       {/* Product Grid */}
//       {search.trim() !== "" && (
//         <div className="grid grid-cols-4 gap-4 mb-6">
//           {filteredProducts.map((p) => (
//             <button
//               key={p._id}
//               onClick={() => addToBill(p)}
//               className="bg-blue-100 p-3 rounded hover:bg-blue-200"
//             >
//               {p.name}
//               <div className="text-sm text-gray-600">
//                 ₹{p.price}
//               </div>
//             </button>
//           ))}
//         </div>
//       )}

//       {/* Receipt */}
//       <div id="receipt" className="bg-white p-4 rounded shadow">
//         <h2 className="text-center text-xl font-bold">
//           SGMS Store
//         </h2>

//         <p>
//           Customer: {customer.name}
//           <br />
//           Phone: {customer.phone}
//         </p>

//         <table className="w-full mt-4">
//           <thead>
//             <tr>
//               <th>Product</th>
//               <th>Qty</th>
//               <th>Price</th>
//               <th>Total</th>
//               <th></th>
//             </tr>
//           </thead>
//           <tbody>
//             {billItems.map((item) => (
//               <tr key={item.productId}>
//                 <td>{item.productName}</td>
//                 <td>
//                   <input
//                     type="number"
//                     value={item.quantity}
//                     onChange={(e) =>
//                       updateQuantity(
//                         item.productId,
//                         Number(e.target.value)
//                       )
//                     }
//                     className="w-16 border rounded p-1"
//                   />
//                 </td>
//                 <td>₹{item.price}</td>
//                 <td>₹{item.total}</td>
//                 <td>
//                   <button
//                     onClick={() =>
//                       removeItem(item.productId)
//                     }
//                     className="text-red-600 font-bold"
//                   >
//                     X
//                   </button>
//                 </td>
//               </tr>
//             ))}
//           </tbody>
//         </table>

//         <div className="text-right mt-4 text-xl font-bold">
//           Total: ₹{getTotal()}
//         </div>
//       </div>

//       {/* Buttons */}
//       <div className="mt-6 flex justify-end gap-4">
//         <button
//           onClick={printReceipt}
//           className="bg-gray-600 text-white px-4 py-2 rounded"
//         >
//           Print
//         </button>
//         <button
//           onClick={saveBill}
//           className="bg-green-600 text-white px-4 py-2 rounded"
//         >
//           Save Bill
//         </button>
//       </div>
//     </div>
//   );
// }

// export default BillingPage;
