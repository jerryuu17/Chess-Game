// public/js/chessgame.js
const socket = io();
const chess = new Chess();
const boardElement = document.querySelector(".chessboard");
const statusEl = document.getElementById("status");

let draggedPiece = null;
let sourceSquare = null;
let playerRole = null; // 'w' or 'b' or null (spectator)

// debug logs
console.log("Client script loaded");

// ---------- socket handlers ----------
socket.on("connect", () => {
  console.log("Socket connected:", socket.id);
  statusEl.innerText = "Connected. Waiting for role...";
});

socket.on("playerRole", (role) => {
  playerRole = role;
  console.log("You are player:", role);
  statusEl.innerText = `You are: ${role === "w" ? "WHITE" : "BLACK"}`;
  if (playerRole === "b") boardElement.classList.add("flipped");
  else boardElement.classList.remove("flipped");
  renderBoard(); // update draggability
});

socket.on("spectatorRole", () => {
  playerRole = null;
  statusEl.innerText = "You are a SPECTATOR";
  boardElement.classList.remove("flipped");
  renderBoard();
});

socket.on("boardState", (fen) => {
  console.log("boardState (FEN) received:", fen);
  chess.load(fen);
  renderBoard();
});

socket.on("turn", (turn) => {
  console.log("Turn update:", turn);
  if (turn === "w") {
    statusEl.innerText =
      playerRole === "w" ? "Your turn (WHITE)" : "White to move";
  } else if (turn === "b") {
    statusEl.innerText =
      playerRole === "b" ? "Your turn (BLACK)" : "Black to move";
  }
  renderBoard(); // update draggability based on whose turn
});

socket.on("move", (move) => {
  console.log("Move broadcast from server:", move);
  chess.move(move); // apply server-validated move
  renderBoard();
});

socket.on("invalidMove", (move) => {
  console.log("Server rejected move:", move);
  // simple feedback
  statusEl.innerText = "Invalid move";
  setTimeout(() => {
    // restore turn message after 1s
    socket.emit("requestTurn"); // optional: not required
    renderBoard();
  }, 800);
});

// ---------- helpers ----------
const getPieceUnicode = (piece) => {
  if (!piece) return "";
  const map = {
    p: "♟",
    r: "♜",
    n: "♞",
    b: "♝",
    q: "♛",
    k: "♚",
    P: "♙",
    R: "♖",
    N: "♘",
    B: "♗",
    Q: "♕",
    K: "♔",
  };
  const key = piece.color === "w" ? piece.type.toUpperCase() : piece.type;
  return map[key] || "";
};

const coordFromRowCol = (row, col) => String.fromCharCode(97 + col) + (8 - row);

// ---------- rendering & drag/drop ----------
const renderBoard = () => {
  const board = chess.board();
  boardElement.innerHTML = "";

  board.forEach((row, rowIndex) => {
    row.forEach((square, colIndex) => {
      const sq = document.createElement("div");
      sq.classList.add(
        "square",
        (rowIndex + colIndex) % 2 === 0 ? "light" : "dark"
      );
      sq.dataset.row = rowIndex;
      sq.dataset.col = colIndex;

      // piece
      if (square) {
        const p = document.createElement("div");
        p.classList.add("piece", square.color === "w" ? "white" : "black");
        p.innerText = getPieceUnicode(square);

        // draggable only if: you are assigned that color AND it is that color's turn
        const canDrag =
          playerRole === square.color && chess.turn() === square.color;
        p.draggable = !!canDrag;
        if (canDrag) p.classList.add("draggable");
        else p.classList.remove("draggable");

        p.addEventListener("dragstart", (e) => {
          if (!p.draggable) return;
          draggedPiece = p;
          sourceSquare = { row: rowIndex, col: colIndex };
          e.dataTransfer.setData("text/plain", "drag"); // required for Firefox
        });

        p.addEventListener("dragend", () => {
          draggedPiece = null;
          sourceSquare = null;
        });

        sq.appendChild(p);
      }

      // drag/drop on squares
      sq.addEventListener("dragover", (e) => e.preventDefault());
      sq.addEventListener("drop", (e) => {
        e.preventDefault();
        if (!draggedPiece || !sourceSquare) return;

        const target = {
          row: parseInt(sq.dataset.row),
          col: parseInt(sq.dataset.col),
        };
        const from = coordFromRowCol(sourceSquare.row, sourceSquare.col);
        const to = coordFromRowCol(target.row, target.col);

        // instead of applying move locally, ask server to validate
        console.log("Requesting move:", { from, to });
        socket.emit("move", { from, to });

        // clear drag state (server will broadcast valid move)
        draggedPiece = null;
        sourceSquare = null;
      });

      boardElement.appendChild(sq);
    });
  });
};

// initial render (starting position)
renderBoard();
