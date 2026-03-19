import { useState } from "react";
import { useAppContext } from "../context/AppContext";

export default function WelcomeModal() {
  const { loginStatus, userID } = useAppContext();
  const [isDismissed, setIsDismissed] = useState(false);
  const [participantId, setParticipantId] = useState("");

  // Don't render during the brief login-check transition (avoids flash)
  if (loginStatus === "logging in") return null;
  if (isDismissed) return null;

  const startWithId = () => {
    const id = participantId.trim();
    if (!id) return;
    const newUrl = new URL(window.location.href);
    newUrl.searchParams.set("user", id);
    window.location.href = newUrl.toString();
  };

  const playWithoutData = () => {
    setIsDismissed(true);
  };

  const logOut = () => {
    const newUrl = new URL(window.location.href);
    newUrl.searchParams.delete("user");
    window.location.href = newUrl.toString();
  };

  const consentText = (
    <div style={styles.consentText}>
      <p>
        <strong>BricolMage</strong> is a digital collage tool for research. As you use it,{" "}
        <strong>with your consent, we will collect data on how you work</strong> — including
        the images and text you combine, when and how you combine them, and the history of
        your canvas. We plan to analyze this data for our research on creative processes.
        We are not collecting any data beyond your in-tool actions.
      </p>
    </div>
  );

  // State 2: user param in URL, logged in
  if (loginStatus === "logged in" && userID) {
    return (
      <div style={styles.overlay}>
        <div style={styles.modal}>
          <h1 style={styles.heading}>
            Welcome, <span style={styles.accent}>{userID}</span>!
          </h1>
          {consentText}
          <p style={styles.consentPrompt}>
            By clicking below, you acknowledge that you understand and consent to this data collection.
          </p>
          <div style={styles.buttonGroup}>
            <button onClick={() => setIsDismissed(true)} style={styles.primaryBtn}>
              I understand — let's go!
            </button>
            <p style={styles.orText}>Or, if you'd prefer...</p>
            <button onClick={logOut} style={styles.secondaryBtn}>
              Play without collecting data
            </button>
          </div>
        </div>
      </div>
    );
  }

  // State 1: no user in URL, logged out
  return (
    <div style={styles.overlay}>
      <div style={styles.modal}>
        <h1 style={styles.heading}>Welcome!</h1>
        {consentText}
        <p style={styles.consentPrompt}>
          To start with data collection, enter the participant ID you were given:
        </p>
        <input
          style={styles.input}
          type="text"
          placeholder="Participant ID"
          value={participantId}
          onChange={(e) => setParticipantId(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && startWithId()}
          autoFocus
        />
        <div style={styles.buttonGroup}>
          <button
            onClick={startWithId}
            disabled={!participantId.trim()}
            style={participantId.trim() ? styles.primaryBtn : styles.primaryBtnDisabled}
          >
            Log in
          </button>
          <p style={styles.orText}>Or...</p>
          <button onClick={playWithoutData} style={styles.secondaryBtn}>
            Play without collecting data
          </button>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.55)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
  },
  modal: {
    background: "#fff",
    borderRadius: 10,
    padding: "40px 48px",
    maxWidth: 560,
    width: "100%",
    margin: "0 16px",
    maxHeight: "90vh",
    overflowY: "auto",
    fontFamily: "Georgia, serif",
    boxShadow: "0 8px 32px rgba(0,0,0,0.18)",
  },
  heading: {
    fontSize: 28,
    fontWeight: 700,
    marginBottom: 20,
    color: "#1a1a1a",
  },
  accent: {
    color: "#885500",
    fontStyle: "italic",
  },
  consentText: {
    color: "#444",
    lineHeight: 1.65,
    marginBottom: 20,
    fontSize: 15,
  },
  consentPrompt: {
    fontWeight: 600,
    color: "#333",
    marginBottom: 12,
    fontSize: 14,
  },
  input: {
    width: "100%",
    padding: "10px 12px",
    border: "1px solid #ccc",
    borderRadius: 6,
    fontSize: 15,
    fontFamily: "Georgia, serif",
    boxSizing: "border-box",
    marginBottom: 16,
  },
  buttonGroup: {
    display: "flex",
    flexDirection: "column",
    gap: 0,
  },
  primaryBtn: {
    padding: "12px 24px",
    background: "#3a2a1a",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    fontSize: 15,
    fontWeight: 600,
    cursor: "pointer",
    fontFamily: "Georgia, serif",
    marginBottom: 12,
  },
  primaryBtnDisabled: {
    padding: "12px 24px",
    background: "#ccc",
    color: "#888",
    border: "none",
    borderRadius: 6,
    fontSize: 15,
    fontWeight: 600,
    cursor: "not-allowed",
    fontFamily: "Georgia, serif",
    marginBottom: 12,
  },
  orText: {
    textAlign: "center",
    color: "#999",
    margin: "0 0 12px 0",
    fontSize: 13,
  },
  secondaryBtn: {
    padding: "12px 24px",
    background: "#eee",
    color: "#555",
    border: "none",
    borderRadius: 6,
    fontSize: 14,
    cursor: "pointer",
    fontFamily: "Georgia, serif",
  },
};
