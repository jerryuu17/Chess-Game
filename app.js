// app.js
const express = require("express");
const socketio = require("socket.io");
const http = require("http");
const { Chess } = require("chess.js");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = socketio(server);

const chess = new Chess();
let players = {}; // { white: socketId, black: socketId }

app.set("view engine", "ejs");
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.render("index", { title: "Chess Game" });
});

io.on("connection", (socket) => {
  console.log("Connected:", socket.id);

  // assign role
  if (!players.white) {
    players.white = socket.id;
    socket.emit("playerRole", "w");
    console.log("Assigned WHITE ->", socket.id);
  } else if (!players.black) {
    players.black = socket.id;
    socket.emit("playerRole", "b");
    console.log("Assigned BLACK ->", socket.id);
  } else {
    socket.emit("spectatorRole");
    console.log("Assigned SPECTATOR ->", socket.id);
  }

  // send current board + turn to the new socket
  socket.emit("boardState", chess.fen());
  socket.emit("turn", chess.turn());

  socket.on("disconnect", () => {
    console.log("Disconnected:", socket.id);
    if (socket.id === players.white) {
      delete players.white;
      console.log("White removed");
    } else if (socket.id === players.black) {
      delete players.black;
      console.log("Black removed");
    }
  });

  socket.on("move", (move) => {
    console.log("Move requested from", socket.id, move);

    // validate that the client who requested is allowed to move
    if (chess.turn() === "w" && socket.id !== players.white) {
      console.log("Reject: it's white's turn but requester is not white");
      return;
    }
    if (chess.turn() === "b" && socket.id !== players.black) {
      console.log("Reject: it's black's turn but requester is not black");
      return;
    }

    try {
      const result = chess.move(move); // move is expected {from: 'e2', to: 'e4'}
      if (result) {
        console.log("Move accepted:", result);
        // broadcast move & new board
        io.emit("move", move);
        io.emit("boardState", chess.fen());
        io.emit("turn", chess.turn());
      } else {
        console.log("Invalid move attempted:", move);
        socket.emit("invalidMove", move);
      }
    } catch (err) {
      console.error("Error applying move:", err);
      socket.emit("invalidMove", move);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("Server listening on", PORT));

