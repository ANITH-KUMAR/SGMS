import React, { useEffect, useState, useCallback } from "react";
import axios from "axios";

function ExpiryPage() {
  const [items, setItems] = useState([]);
  const [days, setDays] = useState(7);

  // Fetch expiry data (proper hook usage)
  const fetchExpiry = useCallback(async () => {
    try {
      const res = await axios.get(
        `http://localhost:4000/inventory/expiring?days=${days}`
      );
      setItems(res.data.items || []);
    } catch (error) {
      console.error("Error fetching expiry data:", error);
      setItems([]);
    }
  }, [days]);

  useEffect(() => {
    fetchExpiry();
  }, [fetchExpiry]);

  const today = new Date();

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">
        Expiry Tracking
      </h2>

      {/* Filter Buttons */}
      <div className="flex gap-3 mb-6">
        {[7, 15, 30].map((d) => (
          <button
            key={d}
            onClick={() => setDays(d)}
            className={`px-4 py-2 rounded transition ${
              days === d
                ? "bg-blue-700 text-white"
                : "bg-gray-200 hover:bg-gray-300"
            }`}
          >
            Next {d} Days
          </button>
        ))}
      </div>

      {/* Summary */}
      <div className="bg-red-50 border border-red-300 p-4 rounded-xl mb-6">
        <h3 className="font-semibold text-red-700">
          {items.length} item(s) expiring in next {days} days
        </h3>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow p-4">
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-3">Product</th>
              <th className="p-3">Brand</th>
              <th className="p-3">Quantity</th>
              <th className="p-3">Expiry Date</th>
              <th className="p-3">Days Left</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, index) => {
              const expiryDate = new Date(item.expiryDate);
              const daysLeft = Math.ceil(
                (expiryDate - today) /
                  (1000 * 60 * 60 * 24)
              );

              const isExpired = daysLeft < 0;
              const isCritical = daysLeft <= 3 && daysLeft >= 0;

              return (
                <tr
                  key={index}
                  className={`border-t ${
                    isExpired
                      ? "bg-gray-200"
                      : isCritical
                      ? "bg-red-100"
                      : "hover:bg-gray-50"
                  }`}
                >
                  <td className="p-3 font-medium">
                    {item.name}
                  </td>
                  <td className="p-3">
                    {item.brand}
                  </td>
                  <td className="p-3">
                    {item.quantity}
                  </td>
                  <td className="p-3">
                    {expiryDate.toLocaleDateString()}
                  </td>
                  <td
                    className={`p-3 font-semibold ${
                      isExpired
                        ? "text-gray-600"
                        : isCritical
                        ? "text-red-600"
                        : "text-green-600"
                    }`}
                  >
                    {isExpired
                      ? "Expired"
                      : `${daysLeft} days`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {items.length === 0 && (
          <p className="text-gray-500 mt-4">
            No items expiring soon 🎉
          </p>
        )}
      </div>
    </div>
  );
}

export default ExpiryPage;

