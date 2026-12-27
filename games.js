/**
 * Classic J2ME-style playable games + on-LCD JAR Resource Viewer
 * Rendered at logical 240x320 portrait resolution with full D-Pad & keypad control.
 */

const J2MEGames = (() => {
  const W = 240;
  const H = 320;

  function getHighScore(key) {
    try {
      return Number(localStorage.getItem(`j2me_hs_${key}`)) || 0;
    } catch (_) {
      return 0;
    }
  }

  function setHighScore(key, val) {
    try {
      const prev = getHighScore(key);
      if (val > prev) {
        localStorage.setItem(`j2me_hs_${key}`, String(val));
        return true;
      }
    } catch (_) {
      // ignore
    }
    return false;
  }

  function drawHeader(ctx, title, rightText, bg = '#15232b', fg = '#e2f1f8') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, 24);
    ctx.fillStyle = fg;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, 8, 12);
    if (rightText) {
      ctx.textAlign = 'right';
      ctx.fillText(rightText, W - 8, 12);
    }
  }

  function drawSoftBar(ctx, left, right, bg = '#15232b', fg = '#b9d6e3') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, H - 22, W, 22);
    ctx.fillStyle = fg;
    ctx.font = 'bold 11px monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(left, 8, H - 11);
    ctx.textAlign = 'right';
    ctx.fillText(right, W - 8, H - 11);
  }

  function drawOverlay(ctx, title, sub1, sub2) {
    ctx.fillStyle = 'rgba(10, 18, 22, 0.78)';
    ctx.fillRect(24, 96, W - 48, 124);
    ctx.strokeStyle = '#6db69a';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 96, W - 48, 124);
    ctx.fillStyle = '#f2fbf7';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, W / 2, 128);
    ctx.fillStyle = '#b9dcd0';
    ctx.font = '12px monospace';
    ctx.fillText(sub1, W / 2, 160);
    ctx.fillStyle = '#e7c66b';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(sub2, W / 2, 190);
  }

  /* ----------------------------------------------------------------
   * 1. RẮN SĂN MỒI (Classic Nokia Snake)
   * ---------------------------------------------------------------- */
  function createSnake() {
    const cell = 12;
    const cols = 18;
    const rows = 20;
    const ox = (W - cols * cell) / 2;
    const oy = 34;

    let snake = [];
    let dir = { x: 1, y: 0 };
    let nextDir = { x: 1, y: 0 };
    let food = { x: 12, y: 10 };
    let score = 0;
    let high = getHighScore('snake');
    let speed = 135;
    let acc = 0;
    let paused = false;
    let over = false;
    let wrapWalls = true;

    function spawnFood() {
      let tries = 0;
      while (tries < 200) {
        const fx = Math.floor(Math.random() * cols);
        const fy = Math.floor(Math.random() * rows);
        if (!snake.some((s) => s.x === fx && s.y === fy)) {
          food = { x: fx, y: fy };
          return;
        }
        tries++;
      }
    }

    function reset() {
      snake = [
        { x: 6, y: 10 },
        { x: 5, y: 10 },
        { x: 4, y: 10 },
      ];
      dir = { x: 1, y: 0 };
      nextDir = { x: 1, y: 0 };
      score = 0;
      speed = 135;
      acc = 0;
      paused = false;
      over = false;
      spawnFood();
    }

    reset();

    function turn(nx, ny) {
      if (over || paused) return;
      if (dir.x === -nx && dir.y === -ny) return;
      nextDir = { x: nx, y: ny };
    }

    return {
      title: 'Rắn Săn Mồi',
      getSoftLabels: () => ({ left: paused ? 'Tiếp tục' : 'Tạm dừng', right: 'Thoát' }),
      onKeyDown(key) {
        if (key === 'UP' || key === '2') turn(0, -1);
        else if (key === 'DOWN' || key === '8') turn(0, 1);
        else if (key === 'LEFT' || key === '4') turn(-1, 0);
        else if (key === 'RIGHT' || key === '6') turn(1, 0);
        else if (key === 'OK' || key === '5') {
          if (over) {
            reset();
          } else {
            paused = !paused;
          }
        } else if (key === 'LSK') {
          if (over) reset();
          else paused = !paused;
        } else if (key === '#') {
          wrapWalls = !wrapWalls;
        }
      },
      update(dt) {
        if (paused || over) return;
        acc += dt;
        if (acc < speed) return;
        acc -= speed;
        dir = nextDir;
        let nx = snake[0].x + dir.x;
        let ny = snake[0].y + dir.y;
        if (wrapWalls) {
          if (nx < 0) nx = cols - 1;
          if (nx >= cols) nx = 0;
          if (ny < 0) ny = rows - 1;
          if (ny >= rows) ny = 0;
        } else if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) {
          over = true;
          setHighScore('snake', score);
          high = getHighScore('snake');
          RetroAudio.gameOver();
          return;
        }
        if (snake.some((s) => s.x === nx && s.y === ny)) {
          over = true;
          setHighScore('snake', score);
          high = getHighScore('snake');
          RetroAudio.gameOver();
          return;
        }
        snake.unshift({ x: nx, y: ny });
        if (nx === food.x && ny === food.y) {
          score += 10;
          speed = Math.max(68, 135 - Math.floor(score / 40) * 8);
          RetroAudio.eat();
          spawnFood();
        } else {
          snake.pop();
        }
      },
      render(ctx) {
        ctx.fillStyle = '#9bbc88';
        ctx.fillRect(0, 0, W, H);
        drawHeader(ctx, `ĐIỂM: ${score}`, `KỶ LỤC: ${high}`, '#1e3526', '#d8f0cc');

        // Arena border
        ctx.strokeStyle = '#1e3526';
        ctx.lineWidth = wrapWalls ? 1 : 3;
        ctx.setLineDash(wrapWalls ? [4, 3] : []);
        ctx.strokeRect(ox - 2, oy - 2, cols * cell + 4, rows * cell + 4);
        ctx.setLineDash([]);

        // Subtle grid
        ctx.strokeStyle = 'rgba(30, 53, 38, 0.08)';
        ctx.lineWidth = 1;
        for (let r = 1; r < rows; r++) {
          ctx.beginPath();
          ctx.moveTo(ox, oy + r * cell);
          ctx.lineTo(ox + cols * cell, oy + r * cell);
          ctx.stroke();
        }
        for (let c = 1; c < cols; c++) {
          ctx.beginPath();
          ctx.moveTo(ox + c * cell, oy);
          ctx.lineTo(ox + c * cell, oy + rows * cell);
          ctx.stroke();
        }

        // Food
        ctx.fillStyle = '#b9382c';
        ctx.fillRect(ox + food.x * cell + 2, oy + food.y * cell + 2, cell - 4, cell - 4);
        ctx.fillStyle = '#f2d0a4';
        ctx.fillRect(ox + food.x * cell + 3, oy + food.y * cell + 3, 2, 2);

        // Snake
        snake.forEach((seg, i) => {
          ctx.fillStyle = i === 0 ? '#112217' : '#254230';
          ctx.fillRect(ox + seg.x * cell + 1, oy + seg.y * cell + 1, cell - 2, cell - 2);
          if (i === 0) {
            ctx.fillStyle = '#d8f0cc';
            ctx.fillRect(ox + seg.x * cell + 3, oy + seg.y * cell + 3, 2, 2);
            ctx.fillRect(ox + seg.x * cell + 7, oy + seg.y * cell + 3, 2, 2);
          }
        });

        ctx.fillStyle = '#1e3526';
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(wrapWalls ? '#: Xuyên tường (BẬT)' : '#: Xuyên tường (TẮT)', W / 2, H - 30);

        drawSoftBar(ctx, paused ? 'TIẾP TỤC' : 'TẠM DỪNG', 'THOÁT', '#1e3526', '#d8f0cc');

        if (paused) drawOverlay(ctx, 'TẠM DỪNG', `Điểm hiện tại: ${score}`, 'Bấm OK để tiếp tục');
        if (over) drawOverlay(ctx, 'HẾT LƯỢT!', `Điểm: ${score}  •  Kỷ lục: ${high}`, 'Bấm OK để chơi lại');
      },
    };
  }

  /* ----------------------------------------------------------------
   * 2. XẾP GẠCH CỔ ĐIỂN (Classic Tetris)
   * ---------------------------------------------------------------- */
  function createTetris() {
    const cols = 10;
    const rows = 20;
    const cell = 13;
    const ox = 16;
    const oy = 32;

    const shapes = [
      { m: [[1, 1, 1, 1]], c: '#4fc3dc' },
      { m: [[1, 1], [1, 1]], c: '#e8c547' },
      { m: [[0, 1, 0], [1, 1, 1]], c: '#e07a5f' },
      { m: [[1, 0, 0], [1, 1, 1]], c: '#5c9ce6' },
      { m: [[0, 0, 1], [1, 1, 1]], c: '#e8985e' },
      { m: [[0, 1, 1], [1, 1, 0]], c: '#66bb84' },
      { m: [[1, 1, 0], [0, 1, 1]], c: '#d95d5d' },
    ];

    let board = [];
    let cur = null;
    let next = null;
    let score = 0;
    let lines = 0;
    let level = 1;
    let high = getHighScore('tetris');
    let acc = 0;
    let paused = false;
    let over = false;

    function randomPiece() {
      const s = shapes[Math.floor(Math.random() * shapes.length)];
      return {
        m: s.m.map((r) => r.slice()),
        c: s.c,
        x: Math.floor(cols / 2) - Math.ceil(s.m[0].length / 2),
        y: 0,
      };
    }

    function collides(mat, px, py) {
      for (let r = 0; r < mat.length; r++) {
        for (let c = 0; c < mat[r].length; c++) {
          if (!mat[r][c]) continue;
          const nx = px + c;
          const ny = py + r;
          if (nx < 0 || nx >= cols || ny >= rows) return true;
          if (ny >= 0 && board[ny][nx]) return true;
        }
      }
      return false;
    }

    function rotateMat(mat) {
      const R = mat.length;
      const C = mat[0].length;
      const out = [];
      for (let c = 0; c < C; c++) {
        const row = [];
        for (let r = R - 1; r >= 0; r--) row.push(mat[r][c]);
        out.push(row);
      }
      return out;
    }

    function mergeAndClear() {
      for (let r = 0; r < cur.m.length; r++) {
        for (let c = 0; c < cur.m[r].length; c++) {
          if (!cur.m[r][c]) continue;
          const ny = cur.y + r;
          if (ny >= 0 && ny < rows) board[ny][cur.x + c] = cur.c;
        }
      }
      let cleared = 0;
      for (let r = rows - 1; r >= 0; r--) {
        if (board[r].every((v) => v !== null)) {
          board.splice(r, 1);
          board.unshift(Array(cols).fill(null));
          cleared++;
          r++;
        }
      }
      if (cleared > 0) {
        const pts = [0, 100, 300, 500, 800][cleared] || 1000;
        score += pts * level;
        lines += cleared;
        level = 1 + Math.floor(lines / 8);
        RetroAudio.line();
      } else {
        RetroAudio.hit();
      }
      cur = next;
      next = randomPiece();
      if (collides(cur.m, cur.x, cur.y)) {
        over = true;
        setHighScore('tetris', score);
        high = getHighScore('tetris');
        RetroAudio.gameOver();
      }
    }

    function dropOne() {
      if (!collides(cur.m, cur.x, cur.y + 1)) {
        cur.y++;
      } else {
        mergeAndClear();
      }
    }

    function hardDrop() {
      while (!collides(cur.m, cur.x, cur.y + 1)) {
        cur.y++;
        score += 1;
      }
      mergeAndClear();
    }

    function reset() {
      board = Array.from({ length: rows }, () => Array(cols).fill(null));
      score = 0;
      lines = 0;
      level = 1;
      acc = 0;
      paused = false;
      over = false;
      cur = randomPiece();
      next = randomPiece();
    }

    reset();

    return {
      title: 'Xếp Gạch',
      getSoftLabels: () => ({ left: paused ? 'Tiếp tục' : 'Tạm dừng', right: 'Thoát' }),
      onKeyDown(key) {
        if (over) {
          if (key === 'OK' || key === '5' || key === 'LSK') reset();
          return;
        }
        if (key === 'LSK') {
          paused = !paused;
          return;
        }
        if (paused) {
          if (key === 'OK' || key === '5') paused = false;
          return;
        }
        if (key === 'LEFT' || key === '4') {
          if (!collides(cur.m, cur.x - 1, cur.y)) cur.x--;
        } else if (key === 'RIGHT' || key === '6') {
          if (!collides(cur.m, cur.x + 1, cur.y)) cur.x++;
        } else if (key === 'DOWN' || key === '8') {
          dropOne();
          score += 1;
        } else if (key === 'UP' || key === '2') {
          const rot = rotateMat(cur.m);
          if (!collides(rot, cur.x, cur.y)) cur.m = rot;
          else if (!collides(rot, cur.x - 1, cur.y)) { cur.x--; cur.m = rot; }
          else if (!collides(rot, cur.x + 1, cur.y)) { cur.x++; cur.m = rot; }
        } else if (key === 'OK' || key === '5') {
          hardDrop();
        }
      },
      update(dt) {
        if (paused || over) return;
        const interval = Math.max(110, 560 - (level - 1) * 48);
        acc += dt;
        if (acc >= interval) {
          acc -= interval;
          dropOne();
        }
      },
      render(ctx) {
        ctx.fillStyle = '#182128';
        ctx.fillRect(0, 0, W, H);
        drawHeader(ctx, 'XẾP GẠCH', `CẤP ${level}`, '#0f161b', '#d9e6ee');

        // Board
        ctx.fillStyle = '#0e1419';
        ctx.fillRect(ox, oy, cols * cell, rows * cell);
        ctx.strokeStyle = '#384c59';
        ctx.lineWidth = 2;
        ctx.strokeRect(ox - 1, oy - 1, cols * cell + 2, rows * cell + 2);

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const val = board[r][c];
            if (val) {
              ctx.fillStyle = val;
              ctx.fillRect(ox + c * cell + 1, oy + r * cell + 1, cell - 2, cell - 2);
            } else {
              ctx.fillStyle = 'rgba(255,255,255,0.03)';
              ctx.fillRect(ox + c * cell + 1, oy + r * cell + 1, cell - 2, cell - 2);
            }
          }
        }

        // Ghost
        let gy = cur.y;
        while (!collides(cur.m, cur.x, gy + 1)) gy++;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        for (let r = 0; r < cur.m.length; r++) {
          for (let c = 0; c < cur.m[r].length; c++) {
            if (!cur.m[r][c]) continue;
            ctx.strokeRect(ox + (cur.x + c) * cell + 2, oy + (gy + r) * cell + 2, cell - 4, cell - 4);
          }
        }

        // Active piece
        ctx.fillStyle = cur.c;
        for (let r = 0; r < cur.m.length; r++) {
          for (let c = 0; c < cur.m[r].length; c++) {
            if (!cur.m[r][c]) continue;
            const py = cur.y + r;
            if (py >= 0) {
              ctx.fillRect(ox + (cur.x + c) * cell + 1, oy + py * cell + 1, cell - 2, cell - 2);
            }
          }
        }

        // Side panel
        const sx = ox + cols * cell + 12;
        ctx.fillStyle = '#9bb2c0';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'left';
        ctx.fillText('TIẾP THEO', sx, oy + 12);
        ctx.fillStyle = '#0e1419';
        ctx.fillRect(sx, oy + 20, 68, 56);
        ctx.strokeStyle = '#384c59';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx, oy + 20, 68, 56);

        ctx.fillStyle = next.c;
        const nc = 12;
        const nox = sx + (68 - next.m[0].length * nc) / 2;
        const noy = oy + 20 + (56 - next.m.length * nc) / 2;
        for (let r = 0; r < next.m.length; r++) {
          for (let c = 0; c < next.m[r].length; c++) {
            if (next.m[r][c]) {
              ctx.fillRect(nox + c * nc + 1, noy + r * nc + 1, nc - 2, nc - 2);
            }
          }
        }

        ctx.fillStyle = '#9bb2c0';
        ctx.fillText('ĐIỂM', sx, oy + 102);
        ctx.fillStyle = '#f2f7fa';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(String(score), sx, oy + 118);

        ctx.fillStyle = '#9bb2c0';
        ctx.font = 'bold 10px monospace';
        ctx.fillText('HÀNG', sx, oy + 148);
        ctx.fillStyle = '#f2f7fa';
        ctx.font = 'bold 13px monospace';
        ctx.fillText(String(lines), sx, oy + 164);

        ctx.fillStyle = '#9bb2c0';
        ctx.font = 'bold 10px monospace';
        ctx.fillText('KỶ LỤC', sx, oy + 194);
        ctx.fillStyle = '#e8c547';
        ctx.font = 'bold 12px monospace';
        ctx.fillText(String(high), sx, oy + 210);

        ctx.fillStyle = '#6f8796';
        ctx.font = '9px monospace';
        ctx.fillText('↑: Xoay', sx, oy + 240);
        ctx.fillText('OK: Thả', sx, oy + 253);

        drawSoftBar(ctx, paused ? 'TIẾP TỤC' : 'Tạm dừng', 'THOÁT', '#0f161b', '#d9e6ee');
        if (paused) drawOverlay(ctx, 'TẠM DỪNG', `Điểm: ${score}`, 'Bấm OK để tiếp tục');
        if (over) drawOverlay(ctx, 'KẾT THÚC', `Điểm: ${score}  •  Hàng: ${lines}`, 'Bấm OK để chơi lại');
      },
    };
  }

  /* ----------------------------------------------------------------
   * 3. ĐẬP GẠCH (Classic Bounce / Arkanoid)
   * ---------------------------------------------------------------- */
  function createBreakout() {
    let paddle = { x: W / 2 - 28, y: H - 46, w: 56, h: 9 };
    let ball = { x: W / 2, y: H - 62, vx: 2.2, vy: -3.2, r: 5 };
    let bricks = [];
    let score = 0;
    let lives = 3;
    let level = 1;
    let high = getHighScore('breakout');
    let paused = false;
    let over = false;
    let launched = false;
    const colors = ['#d95d5d', '#e8985e', '#e8c547', '#66bb84', '#5c9ce6'];

    function buildBricks() {
      bricks = [];
      const rows = Math.min(6, 4 + (level - 1));
      const cols = 6;
      const bw = 34;
      const bh = 12;
      const gap = 4;
      const ox = (W - (cols * bw + (cols - 1) * gap)) / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          bricks.push({
            x: ox + c * (bw + gap),
            y: 44 + r * (bh + gap),
            w: bw,
            h: bh,
            color: colors[r % colors.length],
            alive: true,
          });
        }
      }
    }

    function resetBall() {
      launched = false;
      ball.x = paddle.x + paddle.w / 2;
      ball.y = paddle.y - 8;
      ball.vx = (Math.random() > 0.5 ? 1 : -1) * (2.1 + level * 0.15);
      ball.vy = -(3.1 + level * 0.15);
    }

    function reset() {
      score = 0;
      lives = 3;
      level = 1;
      paused = false;
      over = false;
      paddle.x = W / 2 - paddle.w / 2;
      buildBricks();
      resetBall();
    }

    reset();

    return {
      title: 'Đập Gạch',
      getSoftLabels: () => ({ left: paused ? 'Tiếp tục' : 'Tạm dừng', right: 'Thoát' }),
      onKeyDown(key) {
        if (over) {
          if (key === 'OK' || key === '5' || key === 'LSK') reset();
          return;
        }
        if (key === 'LSK') { paused = !paused; return; }
        if (key === 'OK' || key === '5' || key === 'UP' || key === '2') {
          if (paused) paused = false;
          else if (!launched) launched = true;
        }
      },
      update(dt, held) {
        if (paused || over) return;
        const moveSpd = 0.24 * dt;
        if (held.has('LEFT') || held.has('4')) {
          paddle.x = Math.max(4, paddle.x - moveSpd);
        }
        if (held.has('RIGHT') || held.has('6')) {
          paddle.x = Math.min(W - paddle.w - 4, paddle.x + moveSpd);
        }
        if (!launched) {
          ball.x = paddle.x + paddle.w / 2;
          return;
        }
        const scale = dt / 16.67;
        ball.x += ball.vx * scale;
        ball.y += ball.vy * scale;

        if (ball.x - ball.r < 2 || ball.x + ball.r > W - 2) {
          ball.vx *= -1;
          ball.x = Math.max(2 + ball.r, Math.min(W - 2 - ball.r, ball.x));
          RetroAudio.hit();
        }
        if (ball.y - ball.r < 26) {
          ball.vy = Math.abs(ball.vy);
          RetroAudio.hit();
        }

        // Paddle collision
        if (
          ball.vy > 0 &&
          ball.y + ball.r >= paddle.y &&
          ball.y - ball.r <= paddle.y + paddle.h &&
          ball.x >= paddle.x - 2 &&
          ball.x <= paddle.x + paddle.w + 2
        ) {
          const rel = (ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2);
          ball.vx = rel * 3.8;
          ball.vy = -Math.abs(ball.vy);
          RetroAudio.hit();
        }

        // Brick collision
        for (const b of bricks) {
          if (!b.alive) continue;
          if (
            ball.x + ball.r > b.x &&
            ball.x - ball.r < b.x + b.w &&
            ball.y + ball.r > b.y &&
            ball.y - ball.r < b.y + b.h
          ) {
            b.alive = false;
            ball.vy *= -1;
            score += 20;
            RetroAudio.brick();
            break;
          }
        }

        if (bricks.every((b) => !b.alive)) {
          level++;
          score += 100;
          RetroAudio.line();
          buildBricks();
          resetBall();
        }

        if (ball.y > H - 24) {
          lives--;
          if (lives <= 0) {
            over = true;
            setHighScore('breakout', score);
            high = getHighScore('breakout');
            RetroAudio.gameOver();
          } else {
            RetroAudio.boom();
            resetBall();
          }
        }
      },
      render(ctx) {
        ctx.fillStyle = '#1b2029';
        ctx.fillRect(0, 0, W, H);
        drawHeader(ctx, `ĐIỂM: ${score}`, `♥${lives}  LV${level}`, '#12161d', '#dce5ee');

        for (const b of bricks) {
          if (!b.alive) continue;
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x, b.y, b.w, b.h);
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.fillRect(b.x, b.y, b.w, 3);
        }

        ctx.fillStyle = '#dce5ee';
        ctx.fillRect(paddle.x, paddle.y, paddle.w, paddle.h);
        ctx.fillStyle = '#6db69a';
        ctx.fillRect(paddle.x + 8, paddle.y + 2, paddle.w - 16, 3);

        ctx.fillStyle = '#f2e8a7';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        ctx.fill();

        if (!launched && !over && !paused) {
          ctx.fillStyle = '#b9c9d8';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('Bấm OK hoặc ↑ để phóng bóng', W / 2, H / 2 + 30);
        }

        drawSoftBar(ctx, paused ? 'TIẾP TỤC' : 'Tạm dừng', 'THOÁT', '#12161d', '#dce5ee');
        if (paused) drawOverlay(ctx, 'TẠM DỪNG', `Điểm: ${score}`, 'Bấm OK để tiếp tục');
        if (over) drawOverlay(ctx, 'HẾT MẠNG!', `Điểm: ${score}  •  Kỷ lục: ${high}`, 'Bấm OK để chơi lại');
      },
    };
  }

  /* ----------------------------------------------------------------
   * 4. CHIẾN CƠ KHÔNG GIAN (Vertical Space Shooter)
   * ---------------------------------------------------------------- */
  function createShooter() {
    let player = { x: W / 2 - 12, y: H - 56, w: 24, h: 18 };
    let bullets = [];
    let enemies = [];
    let stars = Array.from({ length: 28 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 0.6 + Math.random() * 1.4,
    }));
    let score = 0;
    let lives = 3;
    let high = getHighScore('shooter');
    let spawnTimer = 0;
    let fireTimer = 0;
    let paused = false;
    let over = false;

    function reset() {
      player = { x: W / 2 - 12, y: H - 56, w: 24, h: 18 };
      bullets = [];
      enemies = [];
      score = 0;
      lives = 3;
      spawnTimer = 0;
      fireTimer = 0;
      paused = false;
      over = false;
    }

    reset();

    return {
      title: 'Chiến Cơ',
      getSoftLabels: () => ({ left: paused ? 'Tiếp tục' : 'Tạm dừng', right: 'Thoát' }),
      onKeyDown(key) {
        if (over) {
          if (key === 'OK' || key === '5' || key === 'LSK') reset();
          return;
        }
        if (key === 'LSK') { paused = !paused; return; }
        if (key === 'OK' || key === '5') {
          if (paused) paused = false;
          else {
            bullets.push({ x: player.x + player.w / 2 - 2, y: player.y - 6, w: 4, h: 10 });
            RetroAudio.shoot();
          }
        }
      },
      update(dt, held) {
        if (paused || over) return;
        const spd = 0.19 * dt;
        if (held.has('LEFT') || held.has('4')) player.x = Math.max(4, player.x - spd);
        if (held.has('RIGHT') || held.has('6')) player.x = Math.min(W - player.w - 4, player.x + spd);
        if (held.has('UP') || held.has('2')) player.y = Math.max(40, player.y - spd * 0.8);
        if (held.has('DOWN') || held.has('8')) player.y = Math.min(H - 46, player.y + spd * 0.8);

        // Auto-fire while playing or holding OK/5
        fireTimer += dt;
        if (fireTimer >= 260) {
          fireTimer = 0;
          bullets.push({ x: player.x + player.w / 2 - 2, y: player.y - 6, w: 4, h: 10 });
          RetroAudio.shoot();
        }

        // Stars
        for (const st of stars) {
          st.y += st.s * (dt / 16.67);
          if (st.y > H) { st.y = 24; st.x = Math.random() * W; }
        }

        // Spawn enemies
        spawnTimer += dt;
        const spawnRate = Math.max(420, 950 - Math.floor(score / 120) * 55);
        if (spawnTimer >= spawnRate) {
          spawnTimer = 0;
          const size = 20;
          enemies.push({
            x: 10 + Math.random() * (W - 20 - size),
            y: 24,
            w: size,
            h: 16,
            vy: 1.2 + Math.random() * 0.9 + Math.min(1.5, score / 800),
            hp: 1,
          });
        }

        const scale = dt / 16.67;
        bullets.forEach((b) => (b.y -= 5.2 * scale));
        bullets = bullets.filter((b) => b.y > 20);

        enemies.forEach((e) => (e.y += e.vy * scale));

        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          let hit = false;
          for (let j = bullets.length - 1; j >= 0; j--) {
            const b = bullets[j];
            if (b.x < e.x + e.w && b.x + b.w > e.x && b.y < e.y + e.h && b.y + b.h > e.y) {
              bullets.splice(j, 1);
              hit = true;
              break;
            }
          }
          if (hit) {
            enemies.splice(i, 1);
            score += 25;
            RetroAudio.boom();
            continue;
          }
          const hitPlayer =
            player.x < e.x + e.w &&
            player.x + player.w > e.x &&
            player.y < e.y + e.h &&
            player.y + player.h > e.y;
          if (hitPlayer || e.y > H - 24) {
            enemies.splice(i, 1);
            lives--;
            RetroAudio.boom();
            if (lives <= 0) {
              over = true;
              setHighScore('shooter', score);
              high = getHighScore('shooter');
              RetroAudio.gameOver();
            }
          }
        }
      },
      render(ctx) {
        ctx.fillStyle = '#0e1620';
        ctx.fillRect(0, 0, W, H);

        ctx.fillStyle = 'rgba(220, 235, 248, 0.55)';
        for (const st of stars) {
          ctx.fillRect(st.x, st.y, 1.5, 1.5);
        }

        drawHeader(ctx, `ĐIỂM: ${score}`, `♥${lives}`, '#091017', '#d8e8f5');

        // Player ship
        ctx.fillStyle = '#6db69a';
        ctx.beginPath();
        ctx.moveTo(player.x + player.w / 2, player.y);
        ctx.lineTo(player.x + player.w, player.y + player.h);
        ctx.lineTo(player.x + player.w / 2, player.y + player.h - 5);
        ctx.lineTo(player.x, player.y + player.h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8f5ee';
        ctx.fillRect(player.x + player.w / 2 - 2, player.y + 6, 4, 5);

        // Bullets
        ctx.fillStyle = '#e8c547';
        for (const b of bullets) {
          ctx.fillRect(b.x, b.y, b.w, b.h);
        }

        // Enemies
        for (const e of enemies) {
          ctx.fillStyle = '#d95d5d';
          ctx.fillRect(e.x, e.y + 3, e.w, e.h - 6);
          ctx.fillStyle = '#a33838';
          ctx.fillRect(e.x + 4, e.y, e.w - 8, e.h);
          ctx.fillStyle = '#f2d0a4';
          ctx.fillRect(e.x + 6, e.y + 6, 3, 3);
          ctx.fillRect(e.x + e.w - 9, e.y + 6, 3, 3);
        }

        drawSoftBar(ctx, paused ? 'TIẾP TỤC' : 'Tạm dừng', 'THOÁT', '#091017', '#d8e8f5');
        if (paused) drawOverlay(ctx, 'TẠM DỪNG', `Điểm: ${score}`, 'Bấm OK để tiếp tục');
        if (over) drawOverlay(ctx, 'THẤT THỦ!', `Điểm: ${score}  •  Kỷ lục: ${high}`, 'Bấm OK để chơi lại');
      },
    };
  }

  /* ----------------------------------------------------------------
   * 5. JAR RESOURCE & MANIFEST LCD VIEWER (Real .jar inspection)
   * ---------------------------------------------------------------- */
  function createJarViewer(appData) {
    const imgs = (appData.previewImages || []).map((item) => {
      const img = new Image();
      img.src = item.dataUrl;
      return { ...item, el: img };
    });

    let mode = imgs.length > 0 ? 'sprites' : 'info';
    let idx = 0;
    let scroll = 0;

    const infoLines = [
      `Tên: ${appData.name}`,
      `Hãng: ${appData.vendor}`,
      `Bản: ${appData.version}`,
      `Profile: ${appData.profile}`,
      `CLDC: ${appData.configuration}`,
      `Main: ${appData.mainClass}`,
      `Tệp: ${appData.fileName}`,
      `Cỡ: ${appData.sizeFormatted}`,
      `Tổng tệp: ${appData.stats.totalFiles}`,
      `Số .class: ${appData.stats.classCount}`,
      `Hình ảnh: ${appData.stats.imageCount}`,
      `Âm thanh: ${appData.stats.audioCount}`,
      `---`,
      `Ghi chú JVM:`,
      `Tệp JAR đã giải nén`,
      `& đọc MANIFEST thật.`,
      `Để chạy bytecode .class`,
      `hãy kết nối runtime`,
      `FreeJ2ME/CheerpJ ở`,
      `mục Cài đặt.`,
    ];

    return {
      title: appData.name,
      getSoftLabels: () => ({
        left: mode === 'sprites' ? 'Thông tin' : 'Xem ảnh',
        right: 'Thoát',
      }),
      onKeyDown(key) {
        if (key === 'LSK' || key === 'OK' || key === '5') {
          mode = mode === 'sprites' ? 'info' : 'sprites';
          scroll = 0;
        } else if (mode === 'sprites' && imgs.length > 0) {
          if (key === 'RIGHT' || key === '6') idx = (idx + 1) % imgs.length;
          else if (key === 'LEFT' || key === '4') idx = (idx - 1 + imgs.length) % imgs.length;
        } else if (mode === 'info') {
          if (key === 'DOWN' || key === '8') scroll = Math.min(Math.max(0, infoLines.length - 12), scroll + 1);
          else if (key === 'UP' || key === '2') scroll = Math.max(0, scroll - 1);
        }
      },
      update() {},
      render(ctx) {
        ctx.fillStyle = '#141f24';
        ctx.fillRect(0, 0, W, H);
        drawHeader(
          ctx,
          appData.name.slice(0, 16),
          mode === 'sprites' ? `ẢNH ${imgs.length ? idx + 1 : 0}/${imgs.length}` : 'MANIFEST',
          '#0d1518',
          '#dcebe5'
        );

        if (mode === 'sprites') {
          if (imgs.length === 0) {
            ctx.fillStyle = '#9bb5ad';
            ctx.font = '12px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('JAR không có ảnh PNG/GIF', W / 2, H / 2 - 10);
            ctx.fillText('Bấm LSK xem Manifest', W / 2, H / 2 + 12);
          } else {
            const cur = imgs[idx];
            // Checkerboard preview box
            const bx = 24;
            const by = 46;
            const bw = W - 48;
            const bh = 186;
            ctx.fillStyle = '#223138';
            ctx.fillRect(bx, by, bw, bh);
            ctx.strokeStyle = '#5c8f7d';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(bx, by, bw, bh);

            if (cur.el.complete && cur.el.naturalWidth > 0) {
              const scale = Math.min((bw - 20) / cur.el.naturalWidth, (bh - 20) / cur.el.naturalHeight, 4);
              const dw = cur.el.naturalWidth * scale;
              const dh = cur.el.naturalHeight * scale;
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(cur.el, bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh);
            }

            ctx.fillStyle = '#dcebe5';
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';
            const shortName = cur.name.length > 26 ? '…' + cur.name.slice(-25) : cur.name;
            ctx.fillText(shortName, W / 2, 250);
            ctx.fillStyle = '#8fa9a0';
            ctx.font = '10px monospace';
            ctx.fillText(
              `${cur.el.naturalWidth || '?'}×${cur.el.naturalHeight || '?'}px • ${JarParser.formatSize(cur.size)}`,
              W / 2,
              266
            );
            ctx.fillStyle = '#e8c547';
            ctx.fillText('◄ ► Đổi ảnh  •  OK: Manifest', W / 2, 285);
          }
        } else {
          ctx.fillStyle = '#cde0d9';
          ctx.font = '11px monospace';
          ctx.textAlign = 'left';
          const visible = infoLines.slice(scroll, scroll + 13);
          visible.forEach((line, i) => {
            const text = line.length > 28 ? line.slice(0, 27) + '…' : line;
            ctx.fillText(text, 12, 46 + i * 19);
          });
          ctx.fillStyle = '#7f9b92';
          ctx.font = '10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('▲ ▼ Cuộn thông tin', W / 2, 286);
        }

        drawSoftBar(
          ctx,
          mode === 'sprites' ? 'MANIFEST' : 'XEM ẢNH',
          'THOÁT',
          '#0d1518',
          '#dcebe5'
        );
      },
    };
  }

  return {
    W,
    H,
    getHighScore,
    catalog: [
      {
        id: 'builtin_snake',
        name: 'Rắn Săn Mồi',
        vendor: 'Nokia Classic',
        version: '2.1',
        profile: 'MIDP-2.0',
        type: 'builtin',
        gameKey: 'snake',
        badge: 'Kinh điển',
        color: '#2e6b4e',
        create: createSnake,
      },
      {
        id: 'builtin_tetris',
        name: 'Xếp Gạch Cổ Điển',
        vendor: 'Brick Studio',
        version: '1.8',
        profile: 'MIDP-2.0',
        type: 'builtin',
        gameKey: 'tetris',
        badge: 'Giải đố',
        color: '#345e85',
        create: createTetris,
      },
      {
        id: 'builtin_breakout',
        name: 'Đập Gạch Bounce',
        vendor: 'Java Arcade',
        version: '1.5',
        profile: 'MIDP-2.0',
        type: 'builtin',
        gameKey: 'breakout',
        badge: 'Arcade',
        color: '#9c5238',
        create: createBreakout,
      },
      {
        id: 'builtin_shooter',
        name: 'Chiến Cơ Không Gian',
        vendor: 'SkyForce J2ME',
        version: '2.0',
        profile: 'MIDP-2.0',
        type: 'builtin',
        gameKey: 'shooter',
        badge: 'Hành động',
        color: '#3d4c63',
        create: createShooter,
      },
    ],
    createJarViewer,
  };
})();
