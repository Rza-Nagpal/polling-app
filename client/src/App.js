import React, { useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const API_BASE = "http://localhost:5000";
const SESSION_TOKEN_KEY = "polling-app-session-token";
const SESSION_ROLE_KEY = "polling-app-session-role";

const chartTypes = [
  { key: "bar", label: "Bars" },
  { key: "donut", label: "Donut" },
  { key: "trend", label: "Trend" },
  { key: "compare", label: "Compare" },
];

const chartColors = ["#2f6f73", "#d08c60", "#5d7c9d", "#b76e79", "#7a9e7e", "#c6a15b"];

const defaultCategories = [
  {
    name: "Student",
    pattern: "^\\d{2}[A-Z]{3}\\d{5}$",
    weight: 1,
  },
  {
    name: "Teacher",
    pattern: "^E\\d{4,5}$",
    weight: 3,
  },
];

const adminNavItems = [
  { key: "overview", label: "Overview", meta: "Top summary" },
  { key: "builder", label: "Builder", meta: "Create poll" },
  { key: "rules", label: "Rules", meta: "Weight logic" },
  { key: "analytics", label: "Analytics", meta: "Results + charts" },
];

function getScore(option) {
  if (typeof option.weightedVotes === "number") return option.weightedVotes;
  if (typeof option.votes === "number") return option.votes;
  return 0;
}

function getRawVotes(option) {
  if (typeof option.rawVotes === "number") return option.rawVotes;
  if (typeof option.votes === "number") return option.votes;
  return 0;
}

function getPercentage(option) {
  if (typeof option.weightedPercentage === "number") return option.weightedPercentage;
  if (typeof option.percentage === "number") return option.percentage;
  return 0;
}

function DonutChart({ options, totalScore }) {
  const size = 228;
  const strokeWidth = 25;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="donut-frame">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e3ded2"
          strokeWidth={strokeWidth}
        />

        {totalScore > 0 &&
          options.map((option, index) => {
            const score = getScore(option);
            const length = (score / totalScore) * circumference;
            const strokeDasharray = `${length} ${circumference - length}`;
            const strokeDashoffset = -offset;
            offset += length;

            return (
              <circle
                key={`${option.text}-${index}`}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={chartColors[index % chartColors.length]}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                className="donut-segment"
              />
            );
          })}
      </svg>

      <div className="donut-center">
        <strong>{totalScore}</strong>
        <span>score</span>
      </div>
    </div>
  );
}

function BarChart({ options }) {
  return (
    <div className="chart-bars">
      {options.map((option, index) => {
        const score = getScore(option);
        const percentage = getPercentage(option);

        return (
          <div className="chart-bar-row" key={`${option.text}-${index}`}>
            <div className="chart-bar-top">
              <span>
                <i style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                {option.text}
              </span>
              <strong>{percentage}%</strong>
            </div>

            <div className="chart-bar-track">
              <div
                className="chart-bar-fill"
                style={{
                  width: `${Math.max(percentage, score > 0 ? 7 : 0)}%`,
                  background: `linear-gradient(90deg, ${
                    chartColors[index % chartColors.length]
                  }, rgba(255,255,255,0.45))`,
                }}
              />
            </div>

            <div className="chart-bar-foot">
              <span>{getRawVotes(option)} raw votes</span>
              <span>{score} weighted score</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function TrendChart({ options }) {
  const width = 460;
  const height = 230;
  const padding = 30;
  const steps = [0.12, 0.28, 0.5, 0.76, 1];
  const maxScore = Math.max(...options.map((option) => getScore(option)), 1);

  function buildPoints(score, index) {
    return steps.map((step, stepIndex) => {
      const bend = index % 2 === 0 ? stepIndex * 0.025 : -stepIndex * 0.014;
      const value = score * Math.min(1, step + bend);
      const x = padding + (stepIndex * (width - padding * 2)) / (steps.length - 1);
      const y = height - padding - (value / maxScore) * (height - padding * 2);

      return { x, y };
    });
  }

  return (
    <div className="trend-frame">
      <svg viewBox={`0 0 ${width} ${height}`}>
        {[0, 1, 2, 3].map((line) => {
          const y = padding + (line * (height - padding * 2)) / 3;

          return (
            <line
              key={line}
              x1={padding}
              y1={y}
              x2={width - padding}
              y2={y}
              stroke="#ded6c9"
              strokeDasharray="5 7"
            />
          );
        })}

        {options.map((option, index) => {
          const points = buildPoints(getScore(option), index);
          const linePoints = points.map((point) => `${point.x},${point.y}`).join(" ");
          const areaPath = [
            `M ${points[0].x} ${height - padding}`,
            ...points.map((point) => `L ${point.x} ${point.y}`),
            `L ${points[points.length - 1].x} ${height - padding}`,
            "Z",
          ].join(" ");

          return (
            <g key={`${option.text}-${index}`}>
              <path
                d={areaPath}
                fill={chartColors[index % chartColors.length]}
                opacity="0.1"
                className="trend-area"
              />
              <polyline
                points={linePoints}
                fill="none"
                stroke={chartColors[index % chartColors.length]}
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="trend-line"
              />
              {points.map((point, pointIndex) => (
                <circle
                  key={pointIndex}
                  cx={point.x}
                  cy={point.y}
                  r="4.5"
                  fill="#fffaf2"
                  stroke={chartColors[index % chartColors.length]}
                  strokeWidth="2.5"
                  className="trend-dot"
                />
              ))}
            </g>
          );
        })}
      </svg>

      <p>Estimated momentum based on the current voting distribution.</p>
    </div>
  );
}

function CompareChart({ options }) {
  const sortedOptions = [...options].sort((a, b) => getScore(b) - getScore(a));
  const maxScore = Math.max(...sortedOptions.map((option) => getScore(option)), 1);

  return (
    <div className="compare-chart">
      {sortedOptions.map((option, index) => {
        const score = getScore(option);
        const height = score > 0 ? `${Math.max((score / maxScore) * 100, 12)}%` : "0%";

        return (
          <div className="compare-column" key={`${option.text}-${index}`}>
            <strong>{score}</strong>
            <div className="compare-track">
              <div
                className="compare-fill"
                style={{
                  height,
                  background: `linear-gradient(180deg, ${
                    chartColors[index % chartColors.length]
                  }, rgba(255,255,255,0.55))`,
                }}
              />
            </div>
            <span title={option.text}>{option.text}</span>
            <small>{getPercentage(option)}%</small>
          </div>
        );
      })}
    </div>
  );
}

function ResultsChart({ poll, chartType }) {
  const totalScore = poll.totalWeightedVotes || poll.totalVotes || 0;

  if (chartType === "donut") {
    return (
      <div className="donut-layout">
        <DonutChart options={poll.options} totalScore={totalScore} />
        <div className="chart-legend">
          {poll.options.map((option, index) => (
            <div className="legend-row" key={`${option.text}-${index}`}>
              <span>
                <i style={{ backgroundColor: chartColors[index % chartColors.length] }} />
                {option.text}
              </span>
              <strong>{getPercentage(option)}%</strong>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (chartType === "trend") {
    return <TrendChart options={poll.options} />;
  }

  if (chartType === "compare") {
    return <CompareChart options={poll.options} />;
  }

  return <BarChart options={poll.options} />;
}

function CategoryBreakdown({ poll }) {
  if (!poll.categoryBreakdown || poll.categoryBreakdown.length === 0) {
    return <div className="category-empty">No voter-category data yet.</div>;
  }

  return (
    <div className="category-grid">
      {poll.categoryBreakdown.map((category, index) => (
        <div className="category-tile" key={category.categoryName}>
          <i style={{ backgroundColor: chartColors[index % chartColors.length] }} />
          <div>
            <strong>{category.categoryName}</strong>
            <span>
              {category.rawVotes} raw · {category.weightedVotes} weighted
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}

function App() {
  const [sessionRole, setSessionRole] = useState("user");
  const [sessionToken, setSessionToken] = useState("");
  const [polls, setPolls] = useState([]);
  const [chartSelections, setChartSelections] = useState({});
  const [question, setQuestion] = useState("");
  const [description, setDescription] = useState("");
  const [optionsInput, setOptionsInput] = useState("");
  const [isWeighted, setIsWeighted] = useState(false);
  const [voterCategories, setVoterCategories] = useState(defaultCategories);
  const [voterCodes, setVoterCodes] = useState({});
  const [adminCode, setAdminCode] = useState("");
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [initializingSession, setInitializingSession] = useState(true);
  const [loadingPolls, setLoadingPolls] = useState(true);
  const [creatingPoll, setCreatingPoll] = useState(false);
  const [votingPollId, setVotingPollId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [activeAdminTab, setActiveAdminTab] = useState("overview");

  const adminSectionRefs = useRef({
    overview: null,
    builder: null,
    rules: null,
    analytics: null,
  });

  const visiblePolls = useMemo(() => {
    return polls.filter((poll) => poll.canViewResults);
  }, [polls]);

  const totalVisibleScore = useMemo(() => {
    return visiblePolls.reduce((sum, poll) => {
      return sum + (poll.totalWeightedVotes || poll.totalVotes || 0);
    }, 0);
  }, [visiblePolls]);

  const topPoll = useMemo(() => {
    if (visiblePolls.length === 0) {
      return null;
    }

    return visiblePolls.reduce((best, current) => {
      const bestScore = best.totalWeightedVotes || best.totalVotes || 0;
      const currentScore = current.totalWeightedVotes || current.totalVotes || 0;
      return currentScore > bestScore ? current : best;
    });
  }, [visiblePolls]);

  function clearMessages() {
    setErrorMessage("");
    setSuccessMessage("");
  }

  function saveSession(token, role) {
    localStorage.setItem(SESSION_TOKEN_KEY, token);
    localStorage.setItem(SESSION_ROLE_KEY, role);
    setSessionToken(token);
    setSessionRole(role);
  }

  async function fetchPolls(token) {
    if (!token) {
      return;
    }

    try {
      setLoadingPolls(true);

      const response = await fetch(`${API_BASE}/polls`, {
        headers: {
          "x-session-token": token,
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load polls.");
      }

      const pollList = Array.isArray(data.polls) ? data.polls : [];
      setPolls(pollList);

      setChartSelections((previous) => {
        const nextSelections = { ...previous };

        pollList.forEach((poll) => {
          if (!nextSelections[poll.id]) {
            nextSelections[poll.id] = "bar";
          }
        });

        return nextSelections;
      });
    } catch (error) {
      setErrorMessage(error.message || "Unable to load polls.");
    } finally {
      setLoadingPolls(false);
    }
  }

  async function createSession(role, code = "") {
    try {
      setInitializingSession(true);
      clearMessages();

      const payload = role === "admin" ? { role, adminCode: code } : { role };

      const response = await fetch(`${API_BASE}/session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to create session.");
      }

      saveSession(data.sessionToken, data.role);
      await fetchPolls(data.sessionToken);

      setSuccessMessage(
        data.role === "admin"
          ? "Admin studio unlocked."
          : "Voting session is active."
      );
    } catch (error) {
      setErrorMessage(error.message || "Unable to create session.");
    } finally {
      setInitializingSession(false);
    }
  }

  useEffect(() => {
    createSession("user");
  }, []);

  useEffect(() => {
    if (sessionRole === "admin") {
      setActiveAdminTab("overview");
    }
  }, [sessionRole]);

  function jumpToAdminSection(key) {
    setActiveAdminTab(key);

    const target = adminSectionRefs.current[key];

    if (target) {
      target.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }
  }

  async function handleAdminLogin(event) {
    event.preventDefault();

    if (!adminCode.trim()) {
      setErrorMessage("Please enter the admin code.");
      return;
    }

    await createSession("admin", adminCode.trim());
    setShowAdminModal(false);
    setAdminCode("");
  }

  async function handleSwitchToUser() {
    await createSession("user");
  }

  function updateCategory(index, field, value) {
    setVoterCategories((previous) =>
      previous.map((category, categoryIndex) => {
        if (categoryIndex !== index) {
          return category;
        }

        return {
          ...category,
          [field]: field === "weight" ? Number(value) : value,
        };
      })
    );
  }

  function addCategory() {
    setVoterCategories((previous) => [
      ...previous,
      {
        name: "New Group",
        pattern: "",
        weight: 1,
      },
    ]);
  }

  function removeCategory(index) {
    setVoterCategories((previous) =>
      previous.filter((category, categoryIndex) => categoryIndex !== index)
    );
  }

  async function handleCreatePoll(event) {
    event.preventDefault();
    clearMessages();

    const optionList = optionsInput
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (!question.trim()) {
      setErrorMessage("Please enter a poll question.");
      return;
    }

    if (optionList.length < 2) {
      setErrorMessage("Please enter at least 2 options separated by commas.");
      return;
    }

    if (isWeighted) {
      const validCategories = voterCategories.filter((category) => {
        return category.name.trim() && category.pattern.trim() && Number(category.weight) > 0;
      });

      if (validCategories.length === 0) {
        setErrorMessage("Weighted polls need at least one valid voter group.");
        return;
      }
    }

    try {
      setCreatingPoll(true);

      const response = await fetch(`${API_BASE}/create`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-session-token": sessionToken,
        },
        body: JSON.stringify({
          question: question.trim(),
          description: description.trim(),
          options: optionList,
          isWeighted,
          voterCategories: isWeighted ? voterCategories : [],
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to create poll.");
      }

      setQuestion("");
      setDescription("");
      setOptionsInput("");
      setIsWeighted(false);
      setVoterCategories(defaultCategories);
      setSuccessMessage("Poll created successfully.");
      await fetchPolls(sessionToken);
    } catch (error) {
      setErrorMessage(error.message || "Unable to create poll.");
    } finally {
      setCreatingPoll(false);
    }
  }

  async function handleVote(pollId, optionIndex, pollIsWeighted) {
    clearMessages();

    const voterCode = voterCodes[pollId] || "";

    if (pollIsWeighted && !voterCode.trim()) {
      setErrorMessage("Enter your voter verification code before voting.");
      return;
    }

    try {
      setVotingPollId(pollId);

      const response = await fetch(`${API_BASE}/vote`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-session-token": sessionToken,
        },
        body: JSON.stringify({
          pollId,
          optionIndex,
          voterCode,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to submit vote.");
      }

      setSuccessMessage(
        pollIsWeighted
          ? `Vote recorded as ${data.voterCategory} with weight ${data.voteWeight}.`
          : "Your vote has been recorded."
      );

      await fetchPolls(sessionToken);
    } catch (error) {
      const message = error.message || "Unable to submit vote.";

      if (message.toLowerCase().includes("already voted")) {
        setErrorMessage("You already voted on this poll.");
      } else {
        setErrorMessage(message);
      }
    } finally {
      setVotingPollId("");
    }
  }

  function updateChartType(pollId, chartType) {
    setChartSelections((previous) => ({
      ...previous,
      [pollId]: chartType,
    }));
  }

  return (
    <div className={`app-shell ${sessionRole === "admin" ? "admin-shell" : "user-shell"}`}>
      <div className="grain-layer" />
      <div className="floating-shape shape-one" />
      <div className="floating-shape shape-two" />
      <div className="floating-shape shape-three" />

      <div className="app-container">
        {sessionRole === "admin" ? (
          <section className="admin-screen">
            <aside className="studio-nav">
              <div className="studio-nav-top">
                <div className="studio-mark">PS</div>
              </div>

              <div className="rail-group">
                {adminNavItems.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    className={`rail-button ${activeAdminTab === item.key ? "active" : ""}`}
                    onClick={() => jumpToAdminSection(item.key)}
                  >
                    <span className="rail-label">{item.label}</span>
                    <small className="rail-meta">{item.meta}</small>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="rail-switch"
                onClick={handleSwitchToUser}
                disabled={initializingSession}
              >
                User
              </button>
            </aside>

            <main className="studio-board">
              <header
                ref={(node) => {
                  adminSectionRefs.current.overview = node;
                }}
                className="studio-header"
              >
                <div>
                  <p className="eyebrow">Survey Studio</p>
                  <h1>Design Weighted Decisions</h1>
                  <span>
                    Create polls, assign voter weights, verify identities, and inspect
                    decision analytics.
                  </span>
                </div>

                <div className="studio-status-card">
                  <small>Admin Access</small>
                  <strong>Verified</strong>
                  <p>Full creation and analytics control</p>
                </div>
              </header>

              <section className="studio-metrics">
                <div className="metric-card">
                  <small>Total Polls</small>
                  <strong>{polls.length}</strong>
                  <span>Created in memory</span>
                </div>

                <div className="metric-card">
                  <small>Visible Score</small>
                  <strong>{totalVisibleScore}</strong>
                  <span>Weighted result total</span>
                </div>

                <div className="metric-card wide">
                  <small>Top Poll</small>
                  <strong>{topPoll ? topPoll.question : "No data yet"}</strong>
                  <span>Highest visible weighted score</span>
                </div>
              </section>

              {(errorMessage || successMessage) && (
                <div className="message-row">
                  {errorMessage && <div className="notice error">{errorMessage}</div>}
                  {successMessage && <div className="notice success">{successMessage}</div>}
                </div>
              )}

              <section className="studio-workspace">
                <form
                  ref={(node) => {
                    adminSectionRefs.current.builder = node;
                  }}
                  className="builder-canvas"
                  onSubmit={handleCreatePoll}
                >
                  <div className="builder-heading">
                    <p className="eyebrow">Poll Builder</p>
                    <h2>Compose a Survey</h2>
                    <span>Use standard voting or enable weighted voter groups.</span>
                  </div>

                  <label className="field-block">
                    <span>Question</span>
                    <input
                      value={question}
                      onChange={(event) => setQuestion(event.target.value)}
                      placeholder="Which subject should carry more weightage?"
                    />
                  </label>

                  <label className="field-block">
                    <span>Description</span>
                    <textarea
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder="Optional context for voters"
                    />
                  </label>

                  <label className="field-block">
                    <span>Options</span>
                    <textarea
                      value={optionsInput}
                      onChange={(event) => setOptionsInput(event.target.value)}
                      placeholder="Example: Mathematics, AI, Cloud, Networking"
                    />
                    <small>Separate options with commas.</small>
                  </label>

                  <button className="primary-action" type="submit" disabled={creatingPoll}>
                    {creatingPoll ? "Launching..." : "Launch Poll"}
                  </button>
                </form>

                <aside
                  ref={(node) => {
                    adminSectionRefs.current.rules = node;
                  }}
                  className="rules-engine"
                >
                  <div className="rules-top">
                    <p className="eyebrow">Weight Engine</p>
                    <h2>Voter Rules</h2>
                    <span>Verify voter category using code patterns.</span>
                  </div>

                  <label className="toggle-card">
                    <input
                      type="checkbox"
                      checked={isWeighted}
                      onChange={(event) => setIsWeighted(event.target.checked)}
                    />
                    <span>
                      <strong>Enable weighted voting</strong>
                      <small>Different voter groups can carry different scores.</small>
                    </span>
                  </label>

                  {isWeighted ? (
                    <div className="rules-list">
                      {voterCategories.map((category, index) => (
                        <div className="rule-card" key={index}>
                          <div className="rule-card-head">
                            <strong>Group {index + 1}</strong>
                            <button
                              type="button"
                              onClick={() => removeCategory(index)}
                              disabled={voterCategories.length === 1}
                            >
                              Remove
                            </button>
                          </div>

                          <input
                            value={category.name}
                            onChange={(event) => updateCategory(index, "name", event.target.value)}
                            placeholder="Teacher"
                          />

                          <input
                            value={category.pattern}
                            onChange={(event) =>
                              updateCategory(index, "pattern", event.target.value)
                            }
                            placeholder="^E\\d{4,5}$"
                          />

                          <input
                            type="number"
                            min="1"
                            value={category.weight}
                            onChange={(event) =>
                              updateCategory(index, "weight", event.target.value)
                            }
                            placeholder="Weight"
                          />
                        </div>
                      ))}

                      <button type="button" className="secondary-action" onClick={addCategory}>
                        Add Voter Group
                      </button>

                      <div className="rules-note">
                        <strong>Examples</strong>
                        <span>Student: ^\d{"{2}"}[A-Z]{"{3}"}\d{"{5}"}$</span>
                        <span>Teacher: ^E\d{"{4,5}"}$</span>
                      </div>
                    </div>
                  ) : (
                    <div className="rules-empty">
                      <strong>Standard poll active</strong>
                      <span>Every valid user vote counts as 1.</span>
                    </div>
                  )}
                </aside>
              </section>

              <section
                ref={(node) => {
                  adminSectionRefs.current.analytics = node;
                }}
                className="analytics-studio"
              >
                <div className="section-title-row">
                  <div>
                    <p className="eyebrow">Analytics</p>
                    <h2>Decision Intelligence</h2>
                  </div>
                  <span>Admin can view every result</span>
                </div>

                {loadingPolls ? (
                  <div className="empty-state">Loading polls...</div>
                ) : polls.length === 0 ? (
                  <div className="empty-state">No polls yet. Create your first poll above.</div>
                ) : (
                  <div className="insight-grid">
                    {polls.map((poll) => {
                      const selectedChart = chartSelections[poll.id] || "bar";
                      const topShare = Math.max(
                        ...poll.options.map((option) => getPercentage(option)),
                        0
                      );

                      return (
                        <article className="insight-card" key={poll.id}>
                          <div className="insight-head">
                            <div>
                              <span className={poll.isWeighted ? "poll-chip weighted" : "poll-chip"}>
                                {poll.isWeighted ? "Weighted" : "Standard"}
                              </span>
                              <h3>{poll.question}</h3>
                              {poll.description && <p>{poll.description}</p>}
                            </div>
                          </div>

                          <div className="admin-option-strip">
                            {poll.options.map((option, index) => (
                              <div className="admin-option-pill" key={`${option.text}-${index}`}>
                                <i
                                  style={{
                                    backgroundColor: chartColors[index % chartColors.length],
                                  }}
                                />
                                <span>{option.text}</span>
                                <strong>{getScore(option)}</strong>
                              </div>
                            ))}
                          </div>

                          <div className="chart-tabs">
                            {chartTypes.map((type) => (
                              <button
                                key={type.key}
                                type="button"
                                className={selectedChart === type.key ? "active" : ""}
                                onClick={() => updateChartType(poll.id, type.key)}
                              >
                                {type.label}
                              </button>
                            ))}
                          </div>

                          <div className="chart-stage">
                            <ResultsChart poll={poll} chartType={selectedChart} />
                          </div>

                          <div className="insight-footer">
                            <div>
                              <small>Leading Option</small>
                              <strong>{poll.analytics?.leadingOption || "No votes yet"}</strong>
                            </div>
                            <div>
                              <small>Top Share</small>
                              <strong>{topShare}%</strong>
                            </div>
                            <div>
                              <small>Poll Type</small>
                              <strong>{poll.isWeighted ? "Weighted" : "Standard"}</strong>
                            </div>
                          </div>

                          {poll.isWeighted && <CategoryBreakdown poll={poll} />}
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            </main>
          </section>
        ) : (
          <section className="user-screen">
            <header className="ballot-hero">
              <div>
                <p className="eyebrow">Voting Hall</p>
                <h1>Choose Carefully. See Clearly.</h1>
                <span>
                  Vote once per poll. Weighted surveys may ask for your verification code.
                </span>
              </div>

              <div className="ballot-pass">
                <small>Current Access</small>
                <strong>User Session</strong>
                <p>Results unlock after participation.</p>
                <button
                  type="button"
                  className="primary-action"
                  onClick={() => {
                    clearMessages();
                    setShowAdminModal(true);
                  }}
                >
                  Admin Login
                </button>
              </div>
            </header>

            <section className="user-metrics">
              <div>
                <small>Total Polls</small>
                <strong>{polls.length}</strong>
                <span>Available to vote</span>
              </div>
              <div>
                <small>Visible Score</small>
                <strong>{totalVisibleScore}</strong>
                <span>Unlocked weighted total</span>
              </div>
              <div>
                <small>Top Poll</small>
                <strong>{topPoll ? topPoll.question : "Vote to unlock analytics"}</strong>
                <span>Highest visible score right now</span>
              </div>
            </section>

            {(errorMessage || successMessage) && (
              <div className="message-row">
                {errorMessage && <div className="notice error">{errorMessage}</div>}
                {successMessage && <div className="notice success">{successMessage}</div>}
              </div>
            )}

            <main className="ballot-board">
              <div className="section-title-row">
                <div>
                  <p className="eyebrow">Active Ballots</p>
                  <h2>Available Surveys</h2>
                </div>
                <span>Results reveal after voting</span>
              </div>

              {loadingPolls ? (
                <div className="empty-state">Loading polls...</div>
              ) : polls.length === 0 ? (
                <div className="empty-state">No polls are available right now.</div>
              ) : (
                <div className="ballot-list">
                  {polls.map((poll) => {
                    const selectedChart = chartSelections[poll.id] || "bar";
                    const canSeeResults = poll.canViewResults;

                    return (
                      <article className="ballot-card" key={poll.id}>
                        <div className="ballot-card-head">
                          <div>
                            <span className={poll.isWeighted ? "poll-chip weighted" : "poll-chip"}>
                              {poll.isWeighted ? "Verification Required" : "Open Vote"}
                            </span>
                            <h3>{poll.question}</h3>
                            {poll.description && <p>{poll.description}</p>}
                          </div>

                          <strong>{poll.hasVoted ? "Unlocked" : "Locked"}</strong>
                        </div>

                        {poll.isWeighted && !poll.hasVoted && (
                          <label className="verify-card">
                            <span>Verification Code</span>
                            <input
                              value={voterCodes[poll.id] || ""}
                              onChange={(event) =>
                                setVoterCodes((previous) => ({
                                  ...previous,
                                  [poll.id]: event.target.value,
                                }))
                              }
                              placeholder="Example: 24BAI70031 or E12345"
                            />
                            <small>Your code decides which voter weight applies.</small>
                          </label>
                        )}

                        <div className="ballot-options">
                          {poll.options.map((option, index) => {
                            const canVote =
                              !poll.hasVoted &&
                              !initializingSession &&
                              votingPollId !== poll.id;

                            return (
                              <div className="ballot-option" key={`${option.text}-${index}`}>
                                <div className="ballot-option-top">
                                  <i
                                    style={{
                                      backgroundColor: chartColors[index % chartColors.length],
                                    }}
                                  />
                                  <strong>{option.text}</strong>
                                </div>

                                {canSeeResults ? (
                                  <div className="mini-result">
                                    <div className="mini-result-line">
                                      <span>{getRawVotes(option)} raw</span>
                                      <strong>{getScore(option)} score</strong>
                                    </div>
                                    <div className="mini-result-track">
                                      <div
                                        style={{
                                          width: `${Math.max(
                                            getPercentage(option),
                                            getScore(option) > 0 ? 7 : 0
                                          )}%`,
                                          background: chartColors[index % chartColors.length],
                                        }}
                                      />
                                    </div>
                                    <span>{getPercentage(option)}%</span>
                                  </div>
                                ) : (
                                  <div className="locked-mini">Hidden until you vote</div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => handleVote(poll.id, index, poll.isWeighted)}
                                  disabled={!canVote}
                                  className="vote-action"
                                >
                                  {votingPollId === poll.id
                                    ? "Submitting..."
                                    : poll.hasVoted
                                    ? "Already Voted"
                                    : "Vote"}
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {canSeeResults ? (
                          <div className="result-reveal">
                            <div className="chart-tabs">
                              {chartTypes.map((type) => (
                                <button
                                  key={type.key}
                                  type="button"
                                  className={selectedChart === type.key ? "active" : ""}
                                  onClick={() => updateChartType(poll.id, type.key)}
                                >
                                  {type.label}
                                </button>
                              ))}
                            </div>

                            <div className="chart-stage">
                              <ResultsChart poll={poll} chartType={selectedChart} />
                            </div>
                          </div>
                        ) : (
                          <div className="locked-reveal">
                            <strong>Analytics locked</strong>
                            <span>Vote to reveal charts, percentages, and weighted scores.</span>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </main>
          </section>
        )}

        {showAdminModal && (
          <div className="modal-backdrop">
            <div className="admin-modal">
              <h2>Admin Login</h2>
              <p>Enter the admin code to open the Survey Studio.</p>

              <form onSubmit={handleAdminLogin}>
                <label className="field-block">
                  <span>Admin Code</span>
                  <input
                    type="password"
                    value={adminCode}
                    onChange={(event) => setAdminCode(event.target.value)}
                    placeholder="Enter admin code"
                    autoFocus
                  />
                </label>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="secondary-action"
                    onClick={() => {
                      setShowAdminModal(false);
                      setAdminCode("");
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="primary-action">
                    Enter Studio
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
