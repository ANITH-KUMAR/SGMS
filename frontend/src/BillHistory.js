import React, { useEffect, useState, useCallback } from "react";
import axios from "axios";

function BillHistory() {
  const [bills, setBills] = useState([]);
  const [expanded, setExpanded] = useState(null);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await axios.get(
        "http://localhost:4000/billing/history"
      );

      const sorted = (res.data.bills || []).sort(
        (a, b) =>
          new Date(b.createdAt) - new Date(a.createdAt)
      );

      setBills(sorted);
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const deleteBill = async (phone, billId) => {
    if (!window.confirm("Delete this bill?")) return;

    await axios.delete(
      `http://localhost:4000/billing/history/${phone}/${billId}`
    );

    fetchHistory();
  };

  const clearAll = async () => {
    if (!window.confirm("Clear ALL history?")) return;

    await axios.delete(
      "http://localhost:4000/billing/history/clear"
    );

    fetchHistory();
  };

  return (
    <div>
      {/* Header */}
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">
          Billing History
        </h2>

        <button
          onClick={clearAll}
          className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700 transition"
        >
          Clear All
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-100 text-sm">
            <tr>
              <th className="p-4">Customer</th>
              <th className="p-4">Phone</th>
              <th className="p-4">Date</th>
              <th className="p-4">Total</th>
              <th className="p-4 text-center">
                Actions
              </th>
            </tr>
          </thead>

          <tbody>
            {bills.map((bill) => (
              <React.Fragment key={bill.billId}>
                <tr className="border-t hover:bg-gray-50 text-sm">
                  <td className="p-4 font-medium">
                    {bill.customerName}
                  </td>
                  <td className="p-4">
                    {bill.phoneNumber}
                  </td>
                  <td className="p-4">
                    {new Date(
                      bill.createdAt
                    ).toLocaleString()}
                  </td>
                  <td className="p-4 font-semibold">
                    ₹{bill.subTotal}
                  </td>
                  <td className="p-4 text-center space-x-4">
                    <button
                      onClick={() =>
                        setExpanded(
                          expanded === bill.billId
                            ? null
                            : bill.billId
                        )
                      }
                      className="text-blue-600 hover:text-blue-800 text-sm transition"
                    >
                      View
                    </button>

                    <button
                      onClick={() =>
                        deleteBill(
                          bill.phoneNumber,
                          bill.billId
                        )
                      }
                      className="text-red-500 hover:text-red-700 text-sm"
                    >
                      ✕
                    </button>
                  </td>
                </tr>

                {expanded === bill.billId && (
                  <tr className="bg-gray-50 text-sm">
                    <td colSpan="5" className="p-4">
                      {bill.items.map((item, i) => (
                        <div
                          key={i}
                          className="flex justify-between border-b py-1"
                        >
                          <span>
                            {/* Safe fallback */}
                            {(item.productName ||
                              item.name ||
                              "Product")}{" "}
                            × {item.quantity}
                          </span>
                          <span>
                            ₹
                            {item.total ||
                              item.price *
                                item.quantity}
                          </span>
                        </div>
                      ))}
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>

        {bills.length === 0 && (
          <p className="p-6 text-gray-500">
            No billing history available.
          </p>
        )}
      </div>
    </div>
  );
}

export default BillHistory;


