import React, { useEffect, useState } from "react";
import axios from "axios";

function ProductList() {
  const [products, setProducts] = useState([]);

  useEffect(() => {
    axios.get("http://localhost:4000/products")
      .then(res => setProducts(res.data.products || []));
  }, []);

  return (
    <div>
      <h2 className="text-3xl font-bold mb-6">Products</h2>

      <div className="bg-white shadow-lg rounded-lg p-6">
        <table className="w-full">
          <thead>
            <tr className="border-b">
              <th className="text-left p-3">Name</th>
              <th className="text-left p-3">Brand</th>
              <th className="text-left p-3">Price</th>
              <th className="text-left p-3">Cost</th>
            </tr>
          </thead>

          <tbody>
            {products.map(p => (
              <tr key={p._id} className="border-b hover:bg-gray-100">
                <td className="p-3">{p.name}</td>
                <td className="p-3">{p.brand}</td>
                <td className="p-3">₹{p.price}</td>
                <td className="p-3">₹{p.cost}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default ProductList;
