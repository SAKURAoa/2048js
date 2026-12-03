(function () {
  'use strict';

  var SIZE = 4;
  var BEST_KEY = 'game2048.best';

  var VECTORS = {
    up: { r: -1, c: 0 },
    right: { r: 0, c: 1 },
    down: { r: 1, c: 0 },
    left: { r: 0, c: -1 }
  };

  var KEY_MAP = {
    ArrowUp: 'up',
    ArrowRight: 'right',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    w: 'up',
    d: 'right',
    s: 'down',
    a: 'left',
    W: 'up',
    D: 'right',
    S: 'down',
    A: 'left'
  };

  var boardEl = document.getElementById('board');
  var gridBgEl = document.getElementById('grid-bg');
  var layerEl = document.getElementById('tile-layer');
  var scoreEl = document.getElementById('score');
  var bestEl = document.getElementById('best');
  var scoreBoxEl = scoreEl.parentElement;
  var newGameBtn = document.getElementById('new-game');
  var overlayEl = document.getElementById('overlay');
  var overlayTitleEl = document.getElementById('overlay-title');
  var overlayTextEl = document.getElementById('overlay-text');
  var keepPlayingBtn = document.getElementById('keep-playing');
  var restartBtn = document.getElementById('restart');

  var grid = [];
  var score = 0;
  var best = readBest();
  var won = false;
  var over = false;

  var cellSize = 0;
  var gapSize = 12;

  /* ---------------- 状态工具 ---------------- */

  function emptyGrid() {
    var rows = [];
    for (var r = 0; r < SIZE; r++) {
      var row = [];
      for (var c = 0; c < SIZE; c++) row.push(null);
      rows.push(row);
    }
    return rows;
  }

  function eachTile(fn) {
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (grid[r][c]) fn(grid[r][c]);
      }
    }
  }

  function emptyCells() {
    var list = [];
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        if (!grid[r][c]) list.push({ r: r, c: c });
      }
    }
    return list;
  }

  function addRandomTile() {
    var cells = emptyCells();
    if (!cells.length) return null;
    var spot = cells[Math.floor(Math.random() * cells.length)];
    var value = Math.random() < 0.9 ? 2 : 4;
    var tile = { value: value, r: spot.r, c: spot.c, el: null, merged: false };
    grid[spot.r][spot.c] = tile;
    return tile;
  }

  /* ---------------- 移动与合并 ---------------- */

  // 始终从所选方向的最远端开始遍历，避免同一行重复合并
  function buildTraversals(vector) {
    var rows = [];
    var cols = [];
    for (var i = 0; i < SIZE; i++) {
      rows.push(i);
      cols.push(i);
    }
    if (vector.r === 1) rows.reverse();
    if (vector.c === 1) cols.reverse();
    return { rows: rows, cols: cols };
  }

  function inBounds(pos) {
    return pos.r >= 0 && pos.r < SIZE && pos.c >= 0 && pos.c < SIZE;
  }

  function findFarthest(pos, vector) {
    var prev = { r: pos.r, c: pos.c };
    var cell = { r: prev.r + vector.r, c: prev.c + vector.c };
    while (inBounds(cell) && !grid[cell.r][cell.c]) {
      prev = cell;
      cell = { r: prev.r + vector.r, c: prev.c + vector.c };
    }
    return { farthest: prev, next: inBounds(cell) ? cell : null };
  }

  function move(dir) {
    if (over || !overlayEl.hidden) return;

    var vector = VECTORS[dir];
    var traversals = buildTraversals(vector);
    var ghosts = [];
    var moved = false;
    var gained = 0;

    eachTile(function (tile) { tile.merged = false; });

    for (var i = 0; i < traversals.rows.length; i++) {
      for (var j = 0; j < traversals.cols.length; j++) {
        var r = traversals.rows[i];
        var c = traversals.cols[j];
        var tile = grid[r][c];
        if (!tile) continue;

        var spots = findFarthest({ r: r, c: c }, vector);
        var farther = spots.farthest;
        var other = spots.next ? grid[spots.next.r][spots.next.c] : null;

        if (other && other.value === tile.value && !other.merged) {
          // 合并：被吞掉的方块滑向目标位置后消失
          grid[r][c] = null;
          tile.r = spots.next.r;
          tile.c = spots.next.c;
          other.value *= 2;
          other.merged = true;
          gained += other.value;
          ghosts.push(tile);
          moved = true;
        } else if (farther.r !== r || farther.c !== c) {
          grid[r][c] = null;
          grid[farther.r][farther.c] = tile;
          tile.r = farther.r;
          tile.c = farther.c;
          moved = true;
        }
      }
    }

    if (!moved) return;

    if (gained > 0) {
      score += gained;
      renderScore(gained);
    }
    addRandomTile();
    render(ghosts);
    checkState();
  }

  function movesAvailable() {
    if (emptyCells().length) return true;
    for (var r = 0; r < SIZE; r++) {
      for (var c = 0; c < SIZE; c++) {
        var value = grid[r][c].value;
        if (c + 1 < SIZE && grid[r][c + 1].value === value) return true;
        if (r + 1 < SIZE && grid[r + 1][c].value === value) return true;
      }
    }
    return false;
  }

  /* ---------------- 渲染 ---------------- */

  function cellStep() {
    return cellSize + gapSize;
  }

  function fontSizeFor(value) {
    var digits = String(value).length;
    if (digits <= 2) return cellSize * 0.45;
    if (digits === 3) return cellSize * 0.36;
    if (digits === 4) return cellSize * 0.28;
    return cellSize * 0.22;
  }

  function placeTile(el, r, c, animate) {
    if (!animate) el.style.transition = 'none';
    el.style.width = cellSize + 'px';
    el.style.height = cellSize + 'px';
    el.style.transform = 'translate3d(' + (c * cellStep()) + 'px,' + (r * cellStep()) + 'px,0)';
    if (!animate) {
      void el.offsetWidth; // 强制提交新位置，避免重新布局时产生过渡
      el.style.transition = '';
    }
  }

  function setTileValue(el, value) {
    var inner = el.firstElementChild;
    inner.textContent = String(value);
    inner.dataset.value = value > 2048 ? 'super' : String(value);
    el.dataset.v = String(value);
    el.style.fontSize = fontSizeFor(value) + 'px';
  }

  function createTileEl(tile) {
    var el = document.createElement('div');
    el.className = 'tile tile--new';

    var inner = document.createElement('div');
    inner.className = 'tile-inner';
    el.appendChild(inner);

    setTileValue(el, tile.value);
    placeTile(el, tile.r, tile.c, false);
    layerEl.appendChild(el);
    el.addEventListener('animationend', function () {
      el.classList.remove('tile--new');
    });
    return el;
  }

  function render(ghosts) {
    eachTile(function (tile) {
      var el = tile.el;

      if (!el) {
        tile.el = createTileEl(tile);
        return;
      }

      placeTile(el, tile.r, tile.c, true);

      if (Number(el.dataset.v) !== tile.value) {
        setTileValue(el, tile.value);
        var inner = el.firstElementChild;
        inner.classList.remove('pop');
        void inner.offsetWidth;
        inner.classList.add('pop');
        inner.addEventListener('animationend', function () {
          inner.classList.remove('pop');
        }, { once: true });
      }
    });

    ghosts.forEach(function (ghost) {
      var el = ghost.el;
      ghost.el = null;
      if (!el) return;
      el.classList.add('tile--ghost');
      el.firstElementChild.classList.remove('pop');
      placeTile(el, ghost.r, ghost.c, true);
      setTimeout(function () { el.remove(); }, 140);
    });
  }

  function layout() {
    var rootStyle = getComputedStyle(document.documentElement);
    var gap = parseFloat(rootStyle.getPropertyValue('--gap'));
    gapSize = isNaN(gap) ? 12 : gap;

    var width = layerEl.clientWidth;
    if (!width) return;
    cellSize = (width - gapSize * (SIZE - 1)) / SIZE;

    eachTile(function (tile) {
      if (!tile.el) return;
      placeTile(tile.el, tile.r, tile.c, false);
      tile.el.style.fontSize = fontSizeFor(tile.value) + 'px';
    });
  }

  function buildGridBg() {
    gridBgEl.innerHTML = '';
    for (var i = 0; i < SIZE * SIZE; i++) {
      var cell = document.createElement('div');
      cell.className = 'cell';
      gridBgEl.appendChild(cell);
    }
  }

  /* ---------------- 分数 ---------------- */

  function readBest() {
    try {
      return Number(localStorage.getItem(BEST_KEY)) || 0;
    } catch (err) {
      return 0;
    }
  }

  function renderScore(gained) {
    scoreEl.textContent = String(score);

    if (gained > 0) {
      var floating = document.createElement('span');
      floating.className = 'score-gain';
      floating.textContent = '+' + gained;
      scoreBoxEl.appendChild(floating);
      setTimeout(function () { floating.remove(); }, 720);
    }

    if (score > best) {
      best = score;
      try {
        localStorage.setItem(BEST_KEY, String(best));
      } catch (err) {
        /* 隐私模式下写入失败时忽略即可 */
      }
    }
    bestEl.textContent = String(best);
  }

  /* ---------------- 胜负判定 ---------------- */

  function showOverlay(title, text, canKeepPlaying) {
    overlayTitleEl.textContent = title;
    overlayTextEl.textContent = text;
    keepPlayingBtn.hidden = !canKeepPlaying;
    overlayEl.hidden = false;
  }

  function hideOverlay() {
    overlayEl.hidden = true;
  }

  function checkState() {
    if (!won) {
      var reached = false;
      eachTile(function (tile) {
        if (tile.value >= 2048) reached = true;
      });
      if (reached) {
        won = true;
        showOverlay('你赢了！', '棋盘上出现了 2048，还可以继续挑战更大的数字。', true);
        return;
      }
    }

    if (!movesAvailable()) {
      over = true;
      showOverlay('游戏结束', '没有可以移动的方块了，本局得分 ' + score + ' 分。', false);
    }
  }

  /* ---------------- 开始新局 ---------------- */

  function init() {
    grid = emptyGrid();
    score = 0;
    won = false;
    over = false;

    layerEl.innerHTML = '';
    hideOverlay();

    scoreEl.textContent = '0';
    bestEl.textContent = String(best);

    layout();
    addRandomTile();
    addRandomTile();
    render([]);
  }

  /* ---------------- 输入 ---------------- */

  window.addEventListener('keydown', function (e) {
    var dir = KEY_MAP[e.key];
    if (!dir) return;
    e.preventDefault();
    move(dir);
  });

  var touchStart = null;

  boardEl.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) {
      touchStart = null;
      return;
    }
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });

  boardEl.addEventListener('touchmove', function (e) {
    if (touchStart) e.preventDefault(); // 阻止滑动时页面跟着滚动
  }, { passive: false });

  boardEl.addEventListener('touchend', function (e) {
    if (!touchStart) return;
    var touch = e.changedTouches[0];
    var dx = touch.clientX - touchStart.x;
    var dy = touch.clientY - touchStart.y;
    touchStart = null;

    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      move(dx > 0 ? 'right' : 'left');
    } else {
      move(dy > 0 ? 'down' : 'up');
    }
  });

  newGameBtn.addEventListener('click', init);

  restartBtn.addEventListener('click', init);

  keepPlayingBtn.addEventListener('click', hideOverlay);

  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(layout).observe(layerEl);
  } else {
    window.addEventListener('resize', layout);
  }

  buildGridBg();
  init();
})();
