import "./DashboardWidgets.css";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";

const crimeData = [
  { month: "Jan", cases: 120 },
  { month: "Feb", cases: 90 },
  { month: "Mar", cases: 140 },
  { month: "Apr", cases: 100 },
  { month: "May", cases: 80 },
  { month: "Jun", cases: 60 },
  { month: "Jul", cases: 75 }
];

function CrimeChart() {
  return (
    <div className="panel">

      <div className="panel-header">

        <h2>📈 Crime Statistics</h2>

        <span className="badge">Last 7 Months</span>

      </div>

      <ResponsiveContainer width="100%" height={320}>

        <AreaChart data={crimeData}>

          <defs>

            <linearGradient id="colorCrime" x1="0" y1="0" x2="0" y2="1">

              <stop offset="5%" stopColor="#2563EB" stopOpacity={0.8} />

              <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />

            </linearGradient>

          </defs>

          <CartesianGrid strokeDasharray="3 3" />

          <XAxis dataKey="month" />

          <YAxis />

          <Tooltip />

          <Area
            type="monotone"
            dataKey="cases"
            stroke="#2563EB"
            fillOpacity={1}
            fill="url(#colorCrime)"
          />

        </AreaChart>

      </ResponsiveContainer>

    </div>
  );
}

export default CrimeChart;