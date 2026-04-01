import React, { useEffect, useState } from "react";
import axios from "axios";

function StockPage() {
  const [stock, setStock] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState("");
  const [sortAsc, setSortAsc] = useState(true);
  const [form, setForm] = useState({
    productId: "",
    quantity: "",
    expiryDate: "",
  });
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchStock();
    fetchProducts();
  }, []);

  const fetchStock = async () => {
    const res = await axios.get(
      "http://localhost:4000/inventory/stock"
    );
    setStock(res.data.items || []);
  };

  const fetchProducts = async () => {
    const res = await axios.get("http://localhost:4000/products");
    setProducts(res.data.products || []);
  };

  const handleSubmit = async () => {
    if (!form.productId || !form.quantity) {
      alert("Product and quantity required");
      return;
    }

    await axios.post("http://localhost:4000/inventory/add", {
      productId: form.productId,
      qty: Number(form.quantity),
      expiryDate: form.expiryDate,
    });

    setForm({ productId: "", quantity: "", expiryDate: "" });
    setShowModal(false);
    fetchStock();
  };

  const handleDelete = async (batchNo) => {
    if (!window.confirm("Delete this batch?")) return;

    await axios.delete(
      `http://localhost:4000/inventory/batch/${batchNo}`
    );

    fetchStock();
  };

  const filteredStock = stock.filter(
    (item) =>
      item.name?.toLowerCase().includes(search.toLowerCase()) ||
      item.brand?.toLowerCase().includes(search.toLowerCase())
  );

  const sortedStock = [...filteredStock].sort((a, b) =>
    sortAsc ? a.quantity - b.quantity : b.quantity - a.quantity
  );

  const totalStockMap = {};
  stock.forEach((item) => {
    const key = item.name;
    totalStockMap[key] = (totalStockMap[key] || 0) + item.quantity;
  });

  return (
    <div>
      <h2 className="text-2xl font-bold mb-6">Stock Management</h2>

      {/* Summary */}
      <div className="bg-white p-4 rounded-xl shadow mb-6">
        <h3 className="font-semibold mb-3">Total Stock Per Product</h3>
        <div className="grid grid-cols-4 gap-4">
          {Object.keys(totalStockMap).map((name) => (
            <div key={name} className="bg-blue-50 p-3 rounded-lg">
              <p className="font-medium">{name}</p>
              <p className="text-blue-700 font-bold">
                {totalStockMap[name]} kg
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="flex justify-between mb-4">
        <input
          placeholder="Search product..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="p-2 border rounded w-64"
        />

        <div className="space-x-2">
          <button
            onClick={() => setSortAsc(!sortAsc)}
            className="bg-gray-200 px-3 py-2 rounded"
          >
            Sort by Qty {sortAsc ? "↑" : "↓"}
          </button>

          <button
            onClick={() => setShowModal(true)}
            className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
          >
            + Add Stock
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white shadow rounded-xl overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Product</th>
              <th className="p-4">Brand</th>
              <th className="p-4">Qty (kg)</th>
              <th className="p-4">Expiry</th>
              <th className="p-4 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {sortedStock.map((item, i) => {
              const isLowStock = item.quantity < 1;

              return (
                <tr
                  key={i}
                  className={`border-t ${
                    isLowStock ? "bg-red-50" : "hover:bg-gray-50"
                  }`}
                >
                  <td className="p-4 font-medium">{item.name}</td>
                  <td className="p-4">{item.brand}</td>
                  <td
                    className={`p-4 font-semibold ${
                      isLowStock ? "text-red-600" : ""
                    }`}
                  >
                    {item.quantity} kg
                  </td>
                  <td className="p-4">
                    {item.expiryDate
                      ? new Date(item.expiryDate).toLocaleDateString()
                      : "-"}
                  </td>
                  <td className="p-4 text-center">
                    <button
                      onClick={() => handleDelete(item.batchNo)}
                      className="bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex justify-center items-center">
          <div className="bg-white p-6 rounded-xl w-96">
            <h3 className="text-xl font-semibold mb-4">Add Stock</h3>

            <select
              value={form.productId}
              onChange={(e) =>
                setForm({ ...form, productId: e.target.value })
              }
              className="w-full p-2 border rounded mb-3"
            >
              <option value="">Select Product</option>
              {products.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} - {p.brand}
                </option>
              ))}
            </select>

            <input
              type="number"
              step="0.01"
              placeholder="Quantity (kg)"
              value={form.quantity}
              onChange={(e) =>
                setForm({ ...form, quantity: e.target.value })
              }
              className="w-full p-2 border rounded mb-3"
            />

            <input
              type="date"
              value={form.expiryDate}
              onChange={(e) =>
                setForm({ ...form, expiryDate: e.target.value })
              }
              className="w-full p-2 border rounded mb-3"
            />

            <div className="flex justify-end space-x-2">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 bg-gray-300 rounded"
              >
                Cancel
              </button>

              <button
                onClick={handleSubmit}
                className="px-4 py-2 bg-blue-600 text-white rounded"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default StockPage;
