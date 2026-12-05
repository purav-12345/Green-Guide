"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  HeartHandshake,
  Leaf,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { Header } from "../storefront";
import { accountFetch, useShopper } from "../account";

const goals = [
  [
    "budget",
    "Stay on budget",
    "Prioritize prices and comparable pack sizes.",
    Wallet,
  ],
  [
    "impact",
    "Explore impact",
    "See the footprint and lifecycle behind a pack.",
    Leaf,
  ],
  [
    "variety",
    "Try something new",
    "Explore categories you may not usually shop.",
    ShoppingBag,
  ],
  [
    "basics",
    "Keep it simple",
    "Start with a list and compare whenever you need to.",
    HeartHandshake,
  ],
];
const families = [
  ["oat", "Oat"],
  ["soy", "Soy"],
  ["almond", "Almond"],
  ["rice", "Rice"],
  ["pea", "Pea"],
  ["coconut", "Coconut"],
];

export default function Profile() {
  const { userId } = useShopper();
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    setProfile(null);
    accountFetch("/api/v1/profile")
      .then(async (response) => {
        if (!response.ok) throw Error("Your preferences could not be loaded.");
        if (active) setProfile(await response.json());
      })
      .catch((error) => {
        if (active) setStatus(error.message);
      });
    return () => {
      active = false;
    };
  }, [userId]);

  function toggle(field, item) {
    setProfile((current) => ({
      ...current,
      [field]: current[field].includes(item)
        ? current[field].filter((value) => value !== item)
        : [...current[field], item],
    }));
  }

  async function save(event) {
    event.preventDefault();
    setPending(true);
    try {
      const response = await accountFetch("/api/v1/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error);
      setProfile(data);
      setStatus("Preferences saved.");
    } catch (error) {
      setStatus(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Header />
      <main className="wrap personal-page">
        <h1>Make Green Guide yours</h1>
        <p>
          Choose what helps you shop today. You can change or skip any
          preference.
        </p>
        <a href="/#discover">
          Explore without setting preferences <ArrowRight size={15} />
        </a>
        <p>
          <a href="/recommendations">See product recommendations</a>
        </p>
        {profile ? (
          <form onSubmit={save}>
            <fieldset>
              <legend>What matters to you?</legend>
              <div className="goal-grid">
                {goals.map(([value, title, summary, Icon]) => (
                  <label className="goal-card" key={value}>
                    <input
                      type="checkbox"
                      checked={profile.goals.includes(value)}
                      onChange={() => toggle("goals", value)}
                    />
                    <Icon size={23} aria-hidden="true" />
                    <strong>{title}</strong>
                    <small>{summary}</small>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Which products would you like to explore?</legend>
              <div className="preference-options">
                {families.map(([value, label]) => (
                  <label key={value}>
                    <input
                      type="checkbox"
                      checked={profile.families.includes(value)}
                      onChange={() => toggle("families", value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend>Privacy</legend>
              <label>
                <input
                  type="checkbox"
                  checked={profile.personalization}
                  onChange={(event) =>
                    setProfile({
                      ...profile,
                      personalization: event.target.checked,
                    })
                  }
                />{" "}
                Use my browsing and basket activity to personalize
                recommendations
              </label>
              {profile.signedIn ? (
                <label>
                  <input
                    type="checkbox"
                    checked={profile.leaderboard}
                    onChange={(event) =>
                      setProfile({
                        ...profile,
                        leaderboard: event.target.checked,
                      })
                    }
                  />{" "}
                  Include my current basket’s demo score on the public
                  leaderboard under a generated alias
                </label>
              ) : (
                <p>Sign in to opt into the leaderboard.</p>
              )}
            </fieldset>
            <button disabled={pending} className="primary-button">
              {pending ? "Saving…" : "Save preferences"}
            </button>
          </form>
        ) : (
          !status && <p>Loading preferences…</p>
        )}
        <p role="status">{status}</p>
      </main>
    </>
  );
}
