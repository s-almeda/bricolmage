import { useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { useAppContext } from "../context/AppContext";

type CharacterField = { key: string; value: string };

type Character = {
  characterId: string;
  name: string;
  image: string;
  description: string;
  fields: CharacterField[];
};

function makeCharacter(): Character {
  return {
    characterId: crypto.randomUUID(),
    name: "",
    image: "",
    description: "",
    fields: [],
  };
}

function CharacterSection({
  character,
  index,
  onChange,
  onRemove,
  canRemove,
}: {
  character: Character;
  index: number;
  onChange: (updated: Character) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const update = (patch: Partial<Character>) => onChange({ ...character, ...patch });

  const addField = () =>
    update({ fields: [...character.fields, { key: "", value: "" }] });

  const removeField = (i: number) =>
    update({ fields: character.fields.filter((_, idx) => idx !== i) });

  const updateField = (i: number, patch: Partial<CharacterField>) =>
    update({
      fields: character.fields.map((f, idx) => (idx === i ? { ...f, ...patch } : f)),
    });

  return (
    <div style={styles.characterCard}>
      <div style={styles.cardHeader}>
        <span style={styles.cardLabel}>Character {index + 1}</span>
        {canRemove && (
          <button onClick={onRemove} style={styles.removeBtn}>
            Remove
          </button>
        )}
      </div>

      <div style={styles.fieldRow}>
        <label style={styles.label}>Name</label>
        <input
          style={styles.input}
          placeholder="Character name"
          value={character.name}
          onChange={(e) => update({ name: e.target.value })}
        />
      </div>

      <div style={styles.fieldRow}>
        <label style={styles.label}>Image URL</label>
        <input
          style={styles.input}
          placeholder="https://..."
          value={character.image}
          onChange={(e) => update({ image: e.target.value })}
        />
      </div>
      {character.image && (
        <img
          src={character.image}
          alt={character.name || "character"}
          style={styles.imagePreview}
          onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
        />
      )}

      <div style={styles.fieldRow}>
        <label style={styles.label}>Description</label>
        <textarea
          style={styles.textarea}
          placeholder="Describe this character..."
          value={character.description}
          onChange={(e) => update({ description: e.target.value })}
          rows={3}
        />
      </div>

      <div style={{ marginTop: 12 }}>
        <label style={styles.label}>Additional Fields</label>
        {character.fields.map((field, i) => (
          <div key={i} style={styles.extraField}>
            <input
              style={{ ...styles.input, width: 130, marginRight: 8 }}
              placeholder="Field name (e.g. age)"
              value={field.key}
              onChange={(e) => updateField(i, { key: e.target.value })}
            />
            <input
              style={{ ...styles.input, flex: 1, marginRight: 8 }}
              placeholder="Value"
              value={field.value}
              onChange={(e) => updateField(i, { value: e.target.value })}
            />
            <button onClick={() => removeField(i)} style={styles.removeFieldBtn}>
              ×
            </button>
          </div>
        ))}
        <button onClick={addField} style={styles.addFieldBtn}>
          + Add field
        </button>
      </div>
    </div>
  );
}

export default function Submission() {
  const { backend } = useAppContext();
  const [searchParams] = useSearchParams();
  const userId = searchParams.get("p_id") ?? searchParams.get("user") ?? "";
  const canvasId = userId ? `${userId}-0` : undefined;

  const [collectionTitle, setCollectionTitle] = useState("");
  const [collectionInfo, setCollectionInfo] = useState("");
  const [characters, setCharacters] = useState<Character[]>([makeCharacter()]);
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const updateCharacter = useCallback((index: number, updated: Character) => {
    setCharacters((prev) => prev.map((c, i) => (i === index ? updated : c)));
  }, []);

  const addCharacter = () => setCharacters((prev) => [...prev, makeCharacter()]);

  const removeCharacter = (index: number) =>
    setCharacters((prev) => prev.filter((_, i) => i !== index));

  const handleSubmit = async () => {
    if (!collectionTitle.trim()) {
      setErrorMsg("Please enter a collection title.");
      return;
    }
    if (!userId) {
      setErrorMsg("No participant ID found. Please open this page with ?p_id=... in the URL.");
      return;
    }

    setStatus("submitting");
    setErrorMsg("");

    try {
      await axios.post(`${backend}/api/submit-collection`, {
        userId,
        canvasId,
        collectionTitle: collectionTitle.trim(),
        collectionInfo: collectionInfo.trim() || undefined,
        characters,
      });
      setStatus("success");
    } catch (err) {
      console.error("Submission error:", err);
      setStatus("error");
      setErrorMsg("Something went wrong submitting. Please try again.");
    }
  };

  if (status === "success") {
    return (
      <div style={styles.page}>
        <div style={styles.container}>
          <h1 style={styles.heading}>Submitted!</h1>
          <p style={{ color: "#555", marginTop: 8 }}>
            Your collection <strong>{collectionTitle}</strong> has been submitted successfully.
            Thank you!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <h1 style={styles.heading}>Submit Your Collection</h1>
        {userId && (
          <p style={styles.meta}>Participant: <strong>{userId}</strong>{canvasId ? ` · Canvas: ${canvasId}` : ""}</p>
        )}

        <div style={styles.section}>
          <label style={styles.label}>Collection Title *</label>
          <input
            style={styles.input}
            placeholder="Give your collection a name"
            value={collectionTitle}
            onChange={(e) => setCollectionTitle(e.target.value)}
          />
        </div>

        <div style={styles.section}>
          <label style={styles.label}>Collection Description (optional)</label>
          <textarea
            style={styles.textarea}
            placeholder="Describe your collection..."
            value={collectionInfo}
            onChange={(e) => setCollectionInfo(e.target.value)}
            rows={3}
          />
        </div>

        <div style={styles.section}>
          <label style={{ ...styles.label, fontSize: 16, fontWeight: 600 }}>
            Characters
          </label>
          {characters.map((char, i) => (
            <CharacterSection
              key={char.characterId}
              character={char}
              index={i}
              onChange={(updated) => updateCharacter(i, updated)}
              onRemove={() => removeCharacter(i)}
              canRemove={characters.length > 1}
            />
          ))}
          <button onClick={addCharacter} style={styles.addCharBtn}>
            + Add Character
          </button>
        </div>

        {errorMsg && <p style={styles.error}>{errorMsg}</p>}

        <button
          onClick={handleSubmit}
          disabled={status === "submitting"}
          style={styles.submitBtn}
        >
          {status === "submitting" ? "Submitting..." : "Submit Collection"}
        </button>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: "100vh",
    background: "#f9f6f0",
    padding: "40px 16px",
    fontFamily: "Georgia, serif",
  },
  container: {
    maxWidth: 680,
    margin: "0 auto",
    background: "#fff",
    borderRadius: 8,
    padding: "32px 40px",
    boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
  },
  heading: {
    fontSize: 28,
    fontWeight: 700,
    color: "#2a2a2a",
    marginBottom: 4,
  },
  meta: {
    color: "#888",
    fontSize: 13,
    marginBottom: 24,
  },
  section: {
    marginBottom: 24,
  },
  label: {
    display: "block",
    fontSize: 13,
    fontWeight: 600,
    color: "#555",
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: "0.05em",
  },
  input: {
    width: "100%",
    padding: "8px 10px",
    border: "1px solid #ccc",
    borderRadius: 4,
    fontSize: 14,
    fontFamily: "Georgia, serif",
    boxSizing: "border-box",
  },
  textarea: {
    width: "100%",
    padding: "8px 10px",
    border: "1px solid #ccc",
    borderRadius: 4,
    fontSize: 14,
    fontFamily: "Georgia, serif",
    resize: "vertical",
    boxSizing: "border-box",
  },
  characterCard: {
    border: "1px solid #ddd",
    borderRadius: 6,
    padding: "16px 20px",
    marginBottom: 16,
    background: "#fdf8f3",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  cardLabel: {
    fontWeight: 700,
    fontSize: 14,
    color: "#885500",
  },
  removeBtn: {
    background: "none",
    border: "1px solid #ccc",
    borderRadius: 4,
    padding: "2px 10px",
    cursor: "pointer",
    fontSize: 12,
    color: "#888",
  },
  fieldRow: {
    marginBottom: 12,
  },
  imagePreview: {
    maxWidth: 180,
    borderRadius: 4,
    marginBottom: 12,
    display: "block",
  },
  extraField: {
    display: "flex",
    alignItems: "center",
    marginBottom: 6,
  },
  removeFieldBtn: {
    background: "none",
    border: "none",
    cursor: "pointer",
    fontSize: 18,
    color: "#aaa",
    padding: "0 4px",
    lineHeight: 1,
  },
  addFieldBtn: {
    marginTop: 4,
    background: "none",
    border: "1px dashed #bbb",
    borderRadius: 4,
    padding: "4px 12px",
    cursor: "pointer",
    fontSize: 12,
    color: "#888",
  },
  addCharBtn: {
    width: "100%",
    padding: "10px",
    border: "2px dashed #ccc",
    borderRadius: 6,
    background: "none",
    cursor: "pointer",
    fontSize: 14,
    color: "#888",
    marginTop: 4,
  },
  submitBtn: {
    width: "100%",
    padding: "12px",
    background: "#885500",
    color: "#fff",
    border: "none",
    borderRadius: 6,
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
    marginTop: 8,
    fontFamily: "Georgia, serif",
  },
  error: {
    color: "#c00",
    fontSize: 13,
    marginTop: -8,
    marginBottom: 8,
  },
};
