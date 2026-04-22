const express = require("express");
const cors = require("cors");
const crypto = require("crypto");

const app = express();
const PORT = 5000;
const ADMIN_CODE = "Rza@123_";

const polls = [];
const sessions = new Map();

app.use(
  cors({
    origin: ["http://localhost:3000", "http://localhost:3001"],
  })
);

app.use(express.json());

function createSessionToken() {
  return crypto.randomBytes(24).toString("hex");
}

function createPollId() {
  return `${Date.now()}-${Math.floor(Math.random() * 1000000)}`;
}

function getSessionTokenFromRequest(req) {
  const headerToken = req.headers["x-session-token"];
  const bodyToken = req.body ? req.body.sessionToken : undefined;
  return headerToken || bodyToken || "";
}

function getSessionFromRequest(req) {
  const sessionToken = getSessionTokenFromRequest(req);

  if (!sessionToken || typeof sessionToken !== "string") {
    return null;
  }

  const session = sessions.get(sessionToken);

  if (!session) {
    return null;
  }

  return {
    sessionToken,
    session,
  };
}

function requireSession(req, res) {
  const sessionData = getSessionFromRequest(req);

  if (!sessionData) {
    res.status(401).json({
      message: "A valid sessionToken is required.",
    });
    return null;
  }

  return sessionData;
}

function getTotalRawVotes(poll) {
  return poll.options.reduce((total, option) => total + option.rawVotes, 0);
}

function getTotalWeightedVotes(poll) {
  return poll.options.reduce((total, option) => total + option.weightedVotes, 0);
}

function normalizeCode(value) {
  return String(value || "").trim().toUpperCase();
}

function createRegexFromPattern(pattern) {
  if (!pattern || typeof pattern !== "string") {
    return null;
  }

  try {
    return new RegExp(pattern.trim(), "i");
  } catch (error) {
    return null;
  }
}

function findMatchingVoterCategory(poll, voterCode) {
  if (!poll.isWeighted) {
    return {
      name: "Standard Voter",
      weight: 1,
      pattern: "",
    };
  }

  const normalizedCode = normalizeCode(voterCode);

  return poll.voterCategories.find((category) => {
    const regex = createRegexFromPattern(category.pattern);
    return regex ? regex.test(normalizedCode) : false;
  });
}

function cleanVoterCategories(categories) {
  if (!Array.isArray(categories)) {
    return [];
  }

  return categories
    .map((category) => ({
      name: String(category.name || "").trim(),
      pattern: String(category.pattern || "").trim(),
      weight: Number(category.weight),
    }))
    .filter((category) => {
      return (
        category.name &&
        category.pattern &&
        Number.isFinite(category.weight) &&
        category.weight > 0 &&
        createRegexFromPattern(category.pattern)
      );
    });
}

function getCategoryBreakdown(poll) {
  const breakdown = {};

  poll.votes.forEach((vote) => {
    if (!breakdown[vote.categoryName]) {
      breakdown[vote.categoryName] = {
        categoryName: vote.categoryName,
        rawVotes: 0,
        weightedVotes: 0,
      };
    }

    breakdown[vote.categoryName].rawVotes += 1;
    breakdown[vote.categoryName].weightedVotes += vote.weight;
  });

  return Object.values(breakdown);
}

function buildPollResponse(poll, viewerRole, viewerSessionToken) {
  const totalRawVotes = getTotalRawVotes(poll);
  const totalWeightedVotes = getTotalWeightedVotes(poll);
  const hasVoted = poll.votedSessionTokens.includes(viewerSessionToken);
  const canViewResults = viewerRole === "admin" || hasVoted;

  const options = poll.options.map((option, index) => {
    const rawPercentage =
      totalRawVotes === 0 ? 0 : Math.round((option.rawVotes / totalRawVotes) * 100);

    const weightedPercentage =
      totalWeightedVotes === 0
        ? 0
        : Math.round((option.weightedVotes / totalWeightedVotes) * 100);

    return {
      index,
      text: option.text,
      votes: canViewResults ? option.rawVotes : null,
      rawVotes: canViewResults ? option.rawVotes : null,
      weightedVotes: canViewResults ? option.weightedVotes : null,
      percentage: canViewResults ? weightedPercentage : null,
      rawPercentage: canViewResults ? rawPercentage : null,
      weightedPercentage: canViewResults ? weightedPercentage : null,
    };
  });

  const leadingOption =
    canViewResults && options.length > 0
      ? options.reduce((top, current) => {
          return (current.weightedVotes || 0) > (top.weightedVotes || 0)
            ? current
            : top;
        })
      : null;

  return {
    id: poll.id,
    question: poll.question,
    description: poll.description,
    isWeighted: poll.isWeighted,
    optionCount: poll.options.length,
    totalVotes: canViewResults ? totalWeightedVotes : null,
    totalRawVotes: canViewResults ? totalRawVotes : null,
    totalWeightedVotes: canViewResults ? totalWeightedVotes : null,
    hasVoted,
    canViewResults,
    options,
    voterCategories: viewerRole === "admin" ? poll.voterCategories : [],
    categoryBreakdown: canViewResults ? getCategoryBreakdown(poll) : [],
    analytics: {
      totalVotes: canViewResults ? totalWeightedVotes : null,
      totalRawVotes: canViewResults ? totalRawVotes : null,
      totalWeightedVotes: canViewResults ? totalWeightedVotes : null,
      highestVotes: canViewResults
        ? Math.max(...poll.options.map((option) => option.weightedVotes), 0)
        : null,
      leadingOption: leadingOption ? leadingOption.text : null,
      percentages: canViewResults
        ? options.map((option) => option.weightedPercentage)
        : [],
    },
  };
}

app.get("/", (req, res) => {
  res.send("Backend working");
});

app.post("/session", (req, res) => {
  const { role, adminCode } = req.body;

  if (role !== "user" && role !== "admin") {
    return res.status(400).json({
      message: 'Role must be either "user" or "admin".',
    });
  }

  if (role === "admin" && adminCode !== ADMIN_CODE) {
    return res.status(403).json({
      message: "Invalid admin code.",
    });
  }

  const sessionToken = createSessionToken();

  sessions.set(sessionToken, {
    role,
    createdAt: new Date().toISOString(),
  });

  res.status(201).json({
    message: "Session created successfully.",
    sessionToken,
    role,
  });
});

app.post("/create", (req, res) => {
  const sessionData = requireSession(req, res);

  if (!sessionData) {
    return;
  }

  if (sessionData.session.role !== "admin") {
    return res.status(403).json({
      message: "Only admin sessions can create polls.",
    });
  }

  const {
    question,
    description,
    options,
    isWeighted,
    voterCategories,
  } = req.body;

  if (!question || typeof question !== "string" || !question.trim()) {
    return res.status(400).json({
      message: "Question is required.",
    });
  }

  if (!Array.isArray(options) || options.length < 2) {
    return res.status(400).json({
      message: "Options must be an array with at least 2 items.",
    });
  }

  const cleanedOptions = options
    .filter((option) => typeof option === "string" && option.trim())
    .map((option) => ({
      text: option.trim(),
      rawVotes: 0,
      weightedVotes: 0,
    }));

  if (cleanedOptions.length < 2) {
    return res.status(400).json({
      message: "Please provide at least 2 valid option strings.",
    });
  }

  const weightedPoll = Boolean(isWeighted);
  const cleanedCategories = cleanVoterCategories(voterCategories);

  if (weightedPoll && cleanedCategories.length === 0) {
    return res.status(400).json({
      message: "Weighted polls need at least one valid voter category.",
    });
  }

  const newPoll = {
    id: createPollId(),
    question: question.trim(),
    description: String(description || "").trim(),
    isWeighted: weightedPoll,
    voterCategories: weightedPoll ? cleanedCategories : [],
    options: cleanedOptions,
    votedSessionTokens: [],
    votedCodes: [],
    votes: [],
    createdAt: new Date().toISOString(),
  };

  polls.push(newPoll);

  res.status(201).json({
    message: "Poll created successfully.",
    poll: buildPollResponse(
      newPoll,
      sessionData.session.role,
      sessionData.sessionToken
    ),
  });
});

app.get("/polls", (req, res) => {
  const sessionData = requireSession(req, res);

  if (!sessionData) {
    return;
  }

  const pollList = polls.map((poll) =>
    buildPollResponse(
      poll,
      sessionData.session.role,
      sessionData.sessionToken
    )
  );

  res.json({
    role: sessionData.session.role,
    polls: pollList,
  });
});

app.post("/vote", (req, res) => {
  const sessionData = requireSession(req, res);

  if (!sessionData) {
    return;
  }

  if (sessionData.session.role !== "user") {
    return res.status(403).json({
      message: "Only user sessions can vote on polls.",
    });
  }

  const { pollId, optionIndex, voterCode } = req.body;

  if (!pollId) {
    return res.status(400).json({
      message: "pollId is required.",
    });
  }

  if (optionIndex === undefined || optionIndex === null) {
    return res.status(400).json({
      message: "optionIndex is required.",
    });
  }

  const poll = polls.find((item) => item.id === String(pollId));

  if (!poll) {
    return res.status(404).json({
      message: "Poll not found.",
    });
  }

  if (poll.votedSessionTokens.includes(sessionData.sessionToken)) {
    return res.status(400).json({
      message: "You already voted on this poll",
    });
  }

  const parsedOptionIndex = Number(optionIndex);

  if (
    !Number.isInteger(parsedOptionIndex) ||
    parsedOptionIndex < 0 ||
    parsedOptionIndex >= poll.options.length
  ) {
    return res.status(400).json({
      message: "Invalid optionIndex.",
    });
  }

  const normalizedVoterCode = normalizeCode(voterCode);

  if (poll.isWeighted && !normalizedVoterCode) {
    return res.status(400).json({
      message: "A voter verification code is required for this weighted poll.",
    });
  }

  if (poll.isWeighted && poll.votedCodes.includes(normalizedVoterCode)) {
    return res.status(400).json({
      message: "This voter code has already been used for this poll.",
    });
  }

  const voterCategory = findMatchingVoterCategory(poll, normalizedVoterCode);

  if (poll.isWeighted && !voterCategory) {
    return res.status(403).json({
      message: "Your voter code does not match any allowed voter category.",
    });
  }

  const voteWeight = poll.isWeighted ? voterCategory.weight : 1;
  const categoryName = poll.isWeighted ? voterCategory.name : "Standard Voter";

  poll.options[parsedOptionIndex].rawVotes += 1;
  poll.options[parsedOptionIndex].weightedVotes += voteWeight;
  poll.votedSessionTokens.push(sessionData.sessionToken);

  if (poll.isWeighted) {
    poll.votedCodes.push(normalizedVoterCode);
  }

  poll.votes.push({
    optionIndex: parsedOptionIndex,
    sessionToken: sessionData.sessionToken,
    voterCode: poll.isWeighted ? normalizedVoterCode : "",
    categoryName,
    weight: voteWeight,
    createdAt: new Date().toISOString(),
  });

  res.json({
    message: "Vote recorded successfully.",
    voteWeight,
    voterCategory: categoryName,
    poll: buildPollResponse(
      poll,
      sessionData.session.role,
      sessionData.sessionToken
    ),
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
