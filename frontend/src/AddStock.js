import React, { useState } from "react";
import axios from "axios";

function AddStock() {
  const [form, setForm] = useState({
    productName: "",
    brand: "",
    qty: "",
    price: "",
    cost: "",
    expiryDate: "",
  });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const res = await axios.post(
      "http://localhost:4000/inventory/add",
      form
    );

    alert(res.data.message);
  };

  return (
    <div className="card">
      <h2>Add Inventory Stock</h2>

      <form onSubmit={handleSubmit}>
        <input
          name="productName"
          placeholder="Product Name"
          onChange={handleChange}
          required
        />

        <input
          name="brand"
          placeholder="Brand"
          onChange={handleChange}
        />

        <input
          name="qty"
          type="number"
          step="0.01"
          placeholder="Quantity (kg)"
          onChange={handleChange}
          required
        />

        <input
          name="price"
          type="number"
          step="0.01"
          placeholder="Selling Price (₹/kg)"
          onChange={handleChange}
        />

        <input
          name="cost"
          type="number"
          step="0.01"
          placeholder="Cost Price (₹/kg)"
          onChange={handleChange}
        />

        <input
          name="expiryDate"
          type="date"
          onChange={handleChange}
        />

        <button type="submit">Add Stock</button>
      </form>
    </div>
  );
}

export default AddStock;
