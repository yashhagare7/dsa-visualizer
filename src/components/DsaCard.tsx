import React from "react";
import { Cpu } from "lucide-react";

interface DsaCardProps {
  title: string;
  lines: string[];
  accentColor: string;
  borderColor?: string;
}

export const DsaCard: React.FC<DsaCardProps> = ({
  title,
  lines,
  accentColor,
  borderColor = "#DBEAFE",
}) => {
  return (
    <div className="dsa-card" style={{ borderColor }}>
      <div className="dsa-card-bar" style={{ background: accentColor }} />
      <div className="dsa-card-content">
        <div className="dsa-card-title" style={{ color: accentColor }}>
          <Cpu size={13} />
          <span>{title}</span>
        </div>
        <ul className="dsa-card-list">
          {lines.map((ln, idx) => (
            <li key={idx}>• {ln}</li>
          ))}
        </ul>
      </div>
    </div>
  );
};
