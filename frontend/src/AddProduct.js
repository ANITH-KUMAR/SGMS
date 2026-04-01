import React, { useState } from "react";
import axios from "axios";

function AddProduct() {
  const [form, setForm] = useState({
    name: "",
    brand: "",
    price: "",
    cost: ""
  });

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await axios.post("http://localhost:4000/products", form);
    alert("Product added successfully");
  };

  return (
    <div className="card">
      <h2>Add Product</h2>

      <form onSubmit={handleSubmit}>
        <input name="name" placeholder="Product Name" onChange={handleChange} required />
        <input name="brand" placeholder="Brand" onChange={handleChange} required />
        <input name="price" type="number" step="0.01" placeholder="Price (₹/kg)" onChange={handleChange} required />
        <input name="cost" type="number" step="0.01" placeholder="Cost (₹/kg)" onChange={handleChange} required />
        <button type="submit">Add Product</button>
      </form>
    </div>
  );
}

export default AddProduct;
