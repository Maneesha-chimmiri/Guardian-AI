import "./DashboardWidgets.css";

import {
  FaUsers,
  FaMapMarkedAlt,
  FaPhoneAlt,
  FaRobot
} from "react-icons/fa";

const cards = [

{
title:"Registered Users",
value:"2,350",
icon:<FaUsers />,
color:"#2563EB"
},

{
title:"SOS Alerts",
value:"126",
icon:<FaPhoneAlt />,
color:"#EF4444"
},

{
title:"Live Tracking",
value:"54",
icon:<FaMapMarkedAlt />,
color:"#10B981"
},

{
title:"AI Accuracy",
value:"98%",
icon:<FaRobot />,
color:"#7C3AED"
}

];

function StatsCards(){

return(

<div className="stats-grid">

{

cards.map((item,index)=>(

<div className="stats-card" key={index}>

<div
className="stats-icon"
style={{background:item.color}}
>

{item.icon}

</div>

<div>

<h2>

{item.value}

</h2>

<p>

{item.title}

</p>

</div>

</div>

))

}

</div>

)

}

export default StatsCards;