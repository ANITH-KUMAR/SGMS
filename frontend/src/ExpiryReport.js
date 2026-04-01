import React, { useState } from "react";
import axios from "axios";

function ExpiryReport() {
  const [items, setItems] = useState([]);

  const checkExpiry = async () => {
    const res = await axios.get("http://localhost:4000/inventory/expiring?days=7");
    setItems(res.data.items || []);
  };

  return (
    <div className="card">
      <h2>Expiry Report (Next 7 Days)</h2>

      <button onClick={checkExpiry}>Check Expiry</button>

      <table className="table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Brand</th>
            <th>Quantity</th>
            <th>Days Left</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={index}>
              <td>{item.name}</td>
              <td>{item.brand}</td>
              <td>{item.quantity}</td>
              <td>{item.daysLeft}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default ExpiryReport;

