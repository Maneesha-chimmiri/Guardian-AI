import "./DashboardWidgets.css";
import { FaRobot } from "react-icons/fa";

function AIAssistant() {

  return (

    <div className="panel">

      <div className="panel-header">

        <h2>

          <FaRobot />

          Guardian AI

        </h2>

      </div>

      <p>

        Ask Guardian AI anything related to women safety,
        emergency services or safe routes.

      </p>

      <input
        className="ai-input"
        placeholder="Ask Guardian AI..."
      />

      <button className="ai-button">

        Ask AI

      </button>

    </div>

  );

}

export default AIAssistant;