import React, { useEffect, useState } from "react";
import axios from "axios";

function AnalyticsPage() {
  const [data, setData] = useState({});

  useEffect(() => {
    fetchAnalytics();
  }, []);

  const fetchAnalytics = async () => {
    const res = await axios.get("http://localhost:4000/dashboard");
    setData(res.data.summary || {});
  };

  return (
    <div>
      <h2 className="text-3xl font-bold mb-8">Sales Analytics</h2>

      <div className="grid grid-cols-3 gap-6">

        <Card
          title="Total Revenue (All Time)"
          value={`₹${data.totalRevenue || 0}`}
        />

        <Card
          title="Yearly Revenue"
          value={`₹${data.yearlyRevenue || 0}`}
        />

        <Card
          title="Monthly Revenue"
          value={`₹${data.monthlyRevenue || 0}`}
        />

        <Card
          title="Total Products Sold"
          value={data.totalUnitsSold || 0}
        />

        <Card
          title="Products Sold (This Month)"
          value={data.monthlyUnitsSold || 0}
        />

      </div>
    </div>
  );
}

function Card({ title, value }) {
  return (
    <div className="bg-white shadow-md rounded-xl p-6 hover:shadow-lg transition">
      <h4 className="text-gray-500">{title}</h4>
      <p className="text-2xl font-bold text-blue-600 mt-2">
        {value}
      </p>
    </div>
  );
}

export default AnalyticsPage;
