import React, { useEffect, useState } from "react";
import axios from "axios";

function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({
    name: "",
    brand: "",
    price: "",
    cost: "",
    sku: "",
  });
  const [editingId, setEditingId] = useState(null);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    fetchProducts();
  }, []);

  const fetchProducts = async () => {
    try {
      const res = await axios.get("http://localhost:4000/products");
      setProducts(res.data.products || []);
    } catch (err) {
      console.error("Fetch error:", err);
    }
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async () => {
    if (!form.name.trim()) {
      alert("Product name required");
      return;
    }

    const payload = {
      name: form.name.trim(),
      brand: form.brand?.trim() || "",
      price: Number(form.price) || 0,
      cost: Number(form.cost) || 0,
      sku: form.sku || "",
    };

    try {
      if (editingId) {
        await axios.put(
          `http://localhost:4000/products/${editingId}`,
          payload
        );
      } else {
        await axios.post(
          "http://localhost:4000/products",
          payload
        );
      }

      setForm({
        name: "",
        brand: "",
        price: "",
        cost: "",
        sku: "",
      });

      setEditingId(null);
      setShowModal(false);
      fetchProducts();
    } catch (err) {
      console.error("Backend error:", err.response?.data);
      alert("Failed to save product");
    }
  };

  const handleEdit = (product) => {
    setForm({
      name: product.name || "",
      brand: product.brand || "",
      price: product.price || "",
      cost: product.cost || "",
      sku: product.sku || "",
    });

    setEditingId(product._id);
    setShowModal(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this product?")) return;

    try {
      await axios.delete(`http://localhost:4000/products/${id}`);
      fetchProducts();
    } catch (err) {
      console.error("Delete error:", err);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-bold">Products</h2>
        <button
          onClick={() => {
            setEditingId(null);
            setForm({
              name: "",
              brand: "",
              price: "",
              cost: "",
              sku: "",
            });
            setShowModal(true);
          }}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition"
        >
          + Add Product
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-100">
            <tr>
              <th className="p-4">Name</th>
              <th className="p-4">Brand</th>
              <th className="p-4">Price (₹/kg)</th>
              <th className="p-4">Cost (₹/kg)</th>
              <th className="p-4 text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p._id} className="border-t hover:bg-gray-50">
                <td className="p-4">{p.name}</td>
                <td className="p-4">{p.brand}</td>
                <td className="p-4">₹{p.price}</td>
                <td className="p-4">₹{p.cost}</td>
                <td className="p-4 text-center space-x-2">
                  <button
                    onClick={() => handleEdit(p)}
                    className="bg-yellow-400 px-3 py-1 rounded hover:bg-yellow-500 transition"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(p._id)}
                    className="bg-red-500 text-white px-3 py-1 rounded hover:bg-red-600 transition"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex justify-center items-center">
          <div className="bg-white p-6 rounded-xl w-96 shadow-lg">
            <h3 className="text-xl font-semibold mb-4">
              {editingId ? "Edit Product" : "Add Product"}
            </h3>

            <div className="space-y-3">
              <input
                name="name"
                placeholder="Product Name"
                value={form.name}
                onChange={handleChange}
                className="w-full p-2 border rounded"
              />
              <input
                name="brand"
                placeholder="Brand"
                value={form.brand}
                onChange={handleChange}
                className="w-full p-2 border rounded"
              />
              <input
                name="price"
                placeholder="Price (₹/kg)"
                type="number"
                step="0.01"
                value={form.price}
                onChange={handleChange}
                className="w-full p-2 border rounded"
              />
              <input
                name="cost"
                placeholder="Cost (₹/kg)"
                type="number"
                step="0.01"
                value={form.cost}
                onChange={handleChange}
                className="w-full p-2 border rounded"
              />
            </div>

            <div className="flex justify-end mt-4 space-x-2">
              <button
                onClick={() => {
                  setShowModal(false);
                  setEditingId(null);
                }}
                className="px-4 py-2 rounded bg-gray-300 hover:bg-gray-400"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmit}
                className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700"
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

export default ProductsPage;
