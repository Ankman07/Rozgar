import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import styles from './admin.module.css';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

const LineChart = ({ title, label, color, labels, data }) => {
  const chartData = { labels, datasets: [{ label, data, borderColor: color, tension: 0.1 }] };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { title: { display: true, text: title } },
  };

  return (
    <div className={styles.chart}>
      <Line data={chartData} options={options} />
    </div>
  );
};

export default LineChart;
