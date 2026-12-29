/**
 * 中国象棋游戏逻辑
 * 棋盘: 10行 x 9列
 * 红方在下(行7-9), 黑方在上(行0-2)
 */

class ChineseChess {
    constructor() {
        this.reset();
    }

    reset() {
        // 棋盘初始化 10行9列
        // 红色: R(车) N(马) B(象/相) A(士/仕) K(帅) C(炮) P(兵)
        // 黑色: r(车) n(马) b(象) a(士) k(将) c(炮) p(卒)
        this.board = [
            ['r','n','b','a','k','a','b','n','r'],
            ['','','','','','','','',''],
            ['','c','','','','','','c',''],
            ['','','','','','','','',''],
            ['','','','','','','','',''],
            ['','','','','','','','',''],
            ['','','','','','','','',''],
            ['','C','','','','','','C',''],
            ['','','','','','','','',''],
            ['R','N','B','A','K','A','B','N','R']
        ];
        this.currentTurn = 'red'; // red or black
        this.selectedPiece = null;
        this.lastMove = null;
        this.moveHistory = [];
        this.capturedPieces = { red: [], black: [] };
        this.gameOver = false;
        this.winner = null;
        this.checkPosition = null;
    }

    getPieceName(piece) {
        const names = {
            'K': '帅', 'A': '仕', 'B': '相', 'N': '马', 'R': '车', 'C': '炮', 'P': '兵',
            'k': '将', 'a': '士', 'b': '象', 'n': '马', 'r': '车', 'c': '炮', 'p': '卒'
        };
        return names[piece] || '';
    }

    isRed(piece) {
        return piece && piece === piece.toUpperCase() && piece !== '';
    }

    isBlack(piece) {
        return piece && piece === piece.toLowerCase() && piece !== '';
    }

    getValidMoves(row, col) {
        const piece = this.board[row][col];
        if (!piece) return [];

        const isRedPiece = this.isRed(piece);
        if ((isRedPiece && this.currentTurn !== 'red') || (!isRedPiece && this.currentTurn !== 'black')) {
            return [];
        }

        const moves = [];
        const type = piece.toUpperCase();

        switch (type) {
            case 'K': this._getKingMoves(row, col, isRedPiece, moves); break;
            case 'A': this._getAdvisorMoves(row, col, isRedPiece, moves); break;
            case 'B': this._getElephantMoves(row, col, isRedPiece, moves); break;
            case 'N': this._getKnightMoves(row, col, isRedPiece, moves); break;
            case 'R': this._getRookMoves(row, col, isRedPiece, moves); break;
            case 'C': this._getCannonMoves(row, col, isRedPiece, moves); break;
            case 'P': this._getPawnMoves(row, col, isRedPiece, moves); break;
        }

        // 过滤掉会导致自己被将军的走法
        return moves.filter(move => {
            return !this._wouldBeInCheck(row, col, move.row, move.col, isRedPiece);
        });
    }

    _getKingMoves(row, col, isRed, moves) {
        const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
        const palace = isRed 
            ? { rows: [7,8,9], cols: [3,4,5] }
            : { rows: [0,1,2], cols: [3,4,5] };

        for (const [dr, dc] of dirs) {
            const nr = row + dr, nc = col + dc;
            if (palace.rows.includes(nr) && palace.cols.includes(nc)) {
                const target = this.board[nr][nc];
                if (!target || (isRed && this.isBlack(target)) || (!isRed && this.isRed(target))) {
                    moves.push({row: nr, col: nc});
                }
            }
        }

        // 对面帅(将)见面
        const enemyKing = isRed ? 'k' : 'K';
        const dir = isRed ? -1 : 1;
        let r = row + dir;
        while (r >= 0 && r < 10) {
            if (this.board[r][col] !== '') {
                if (this.board[r][col] === enemyKing) {
                    moves.push({row: r, col: col});
                }
                break;
            }
            r += dir;
        }
    }

    _getAdvisorMoves(row, col, isRed, moves) {
        const dirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
        const palace = isRed 
            ? { rows: [7,8,9], cols: [3,4,5] }
            : { rows: [0,1,2], cols: [3,4,5] };

        for (const [dr, dc] of dirs) {
            const nr = row + dr, nc = col + dc;
            if (palace.rows.includes(nr) && palace.cols.includes(nc)) {
                const target = this.board[nr][nc];
                if (!target || (isRed && this.isBlack(target)) || (!isRed && this.isRed(target))) {
                    moves.push({row: nr, col: nc});
                }
            }
        }
    }

    _getElephantMoves(row, col, isRed, moves) {
        const dirs = [[-2,-2],[-2,2],[2,-2],[2,2]];
        const ownSide = isRed 
            ? r => r >= 5
            : r => r <= 4;

        for (const [dr, dc] of dirs) {
            const nr = row + dr, nc = col + dc;
            const mr = row + dr/2, mc = col + dc/2;
            if (nr >= 0 && nr < 10 && nc >= 0 && nc < 9 && ownSide(nr)) {
                if (this.board[mr][mc] === '') {
                    const target = this.board[nr][nc];
                    if (!target || (isRed && this.isBlack(target)) || (!isRed && this.isRed(target))) {
                        moves.push({row: nr, col: nc});
                    }
                }
            }
        }
    }

    _getKnightMoves(row, col, isRed, moves) {
        const jumps = [
            [-2,-1,[-1,0]], [-2,1,[-1,0]],
            [2,-1,[1,0]], [2,1,[1,0]],
            [-1,-2,[0,-1]], [1,-2,[0,-1]],
            [-1,2,[0,1]], [1,2,[0,1]]
        ];

        for (const [dr, dc, block] of jumps) {
            const nr = row + dr, nc = col + dc;
            const br = row + block[0], bc = col + block[1];
            if (nr >= 0 && nr < 10 && nc >= 0 && nc < 9) {
                if (this.board[br][bc] === '') {
                    const target = this.board[nr][nc];
                    if (!target || (isRed && this.isBlack(target)) || (!isRed && this.isRed(target))) {
                        moves.push({row: nr, col: nc});
                    }
                }
            }
        }
    }

    _getRookMoves(row, col, isRed, moves) {
        const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
        for (const [dr, dc] of dirs) {
            let nr = row + dr, nc = col + dc;
            while (nr >= 0 && nr < 10 && nc >= 0 && nc < 9) {
                const target = this.board[nr][nc];
                if (!target) {
                    moves.push({row: nr, col: nc});
                } else {
                    if (isRed && this.isBlack(target)) moves.push({row: nr, col: nc});
                    if (!isRed && this.isRed(target)) moves.push({row: nr, col: nc});
                    break;
                }
                nr += dr;
                nc += dc;
            }
        }
    }

    _getCannonMoves(row, col, isRed, moves) {
        const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
        for (const [dr, dc] of dirs) {
            let nr = row + dr, nc = col + dc;
            let jumped = false;
            while (nr >= 0 && nr < 10 && nc >= 0 && nc < 9) {
                const target = this.board[nr][nc];
                if (!jumped) {
                    if (!target) {
                        moves.push({row: nr, col: nc});
                    } else {
                        jumped = true;
                    }
                } else {
                    if (target) {
                        if (isRed && this.isBlack(target)) moves.push({row: nr, col: nc});
                        if (!isRed && this.isRed(target)) moves.push({row: nr, col: nc});
                        break;
                    }
                }
                nr += dr;
                nc += dc;
            }
        }
    }

    _getPawnMoves(row, col, isRed, moves) {
        if (isRed) {
            // 红兵向上走
            if (row > 0) moves.push({row: row-1, col: col});
            // 过河后可以左右走
            if (row <= 4) {
                if (col > 0) moves.push({row: row, col: col-1});
                if (col < 8) moves.push({row: row, col: col+1});
            }
        } else {
            // 黑卒向下走
            if (row < 9) moves.push({row: row+1, col: col});
            if (row >= 5) {
                if (col > 0) moves.push({row: row, col: col-1});
                if (col < 8) moves.push({row: row, col: col+1});
            }
        }
    }

    _wouldBeInCheck(fromRow, fromCol, toRow, toCol, isRed) {
        // 模拟走棋
        const captured = this.board[toRow][toCol];
        this.board[toRow][toCol] = this.board[fromRow][fromCol];
        this.board[fromRow][fromCol] = '';

        const inCheck = this._isInCheck(isRed);

        // 恢复
        this.board[fromRow][fromCol] = this.board[toRow][toCol];
        this.board[toRow][toCol] = captured;

        return inCheck;
    }

    _isInCheck(isRed) {
        const king = isRed ? 'K' : 'k';
        let kingRow = -1, kingCol = -1;
        
        for (let r = 0; r < 10; r++) {
            for (let c = 0; c < 9; c++) {
                if (this.board[r][c] === king) {
                    kingRow = r;
                    kingCol = c;
                    break;
                }
            }
            if (kingRow >= 0) break;
        }

        if (kingRow < 0) return false;

        // 检查是否被攻击
        for (let r = 0; r < 10; r++) {
            for (let c = 0; c < 9; c++) {
                const piece = this.board[r][c];
                if (!piece) continue;
                const pieceIsRed = this.isRed(piece);
                if (pieceIsRed === isRed) continue;

                const type = piece.toUpperCase();
                if (type === 'K') {
                    const dirs = [[-1,0],[1,0],[0,-1],[0,1]];
                    for (const [dr, dc] of dirs) {
                        if (r+dr === kingRow && c+dc === kingCol) return true;
                    }
                } else if (type === 'A') {
                    const dirs = [[-1,-1],[-1,1],[1,-1],[1,1]];
                    for (const [dr, dc] of dirs) {
                        if (r+dr === kingRow && c+dc === kingCol) return true;
                    }
                } else if (type === 'B') {
                    const dirs = [[-2,-2],[-2,2],[2,-2],[2,2]];
                    for (const [dr, dc] of dirs) {
                        if (r+dr === kingRow && c+dc === kingCol) {
                            const mr = r+dr/2, mc = c+dc/2;
                            if (this.board[mr][mc] === '') return true;
                        }
                    }
                } else if (type === 'N') {
                    const jumps = [[-2,-1],[-2,1],[2,-1],[2,1],[-1,-2],[1,-2],[-1,2],[1,2]];
                    for (const [dr, dc] of jumps) {
                        if (r+dr === kingRow && c+dc === kingCol) {
                            const blockR = [r+dr/2, r+dr][0];
                            const br = r + (Math.abs(dr)===2?dr/2:0);
                            const bc = c + (Math.abs(dc)===2?dc/2:0);
                            if (this.board[br][bc] === '') return true;
                        }
                    }
                } else if (type === 'R') {
                    if (r === kingRow || c === kingCol) {
                        let clear = true;
                        if (r === kingRow) {
                            const min = Math.min(c, kingCol), max = Math.max(c, kingCol);
                            for (let cc = min+1; cc < max; cc++) {
                                if (this.board[r][cc] !== '') { clear = false; break; }
                            }
                        } else {
                            const min = Math.min(r, kingRow), max = Math.max(r, kingRow);
                            for (let rr = min+1; rr < max; rr++) {
                                if (this.board[rr][c] !== '') { clear = false; break; }
                            }
                        }
                        if (clear) return true;
                    }
                } else if (type === 'C') {
                    if (r === kingRow || c === kingCol) {
                        let pieces = 0;
                        if (r === kingRow) {
                            const min = Math.min(c, kingCol), max = Math.max(c, kingCol);
                            for (let cc = min+1; cc < max; cc++) {
                                if (this.board[r][cc] !== '') pieces++;
                            }
                        } else {
                            const min = Math.min(r, kingRow), max = Math.max(r, kingRow);
                            for (let rr = min+1; rr < max; rr++) {
                                if (this.board[rr][c] !== '') pieces++;
                            }
                        }
                        if (pieces === 1) return true;
                    }
                } else if (type === 'P') {
                    if (isRed) {
                        if (r+1 === kingRow && c === kingCol) return true;
                        if (r <= 4 && ((r === kingRow && c-1 === kingCol) || (r === kingRow && c+1 === kingCol))) return true;
                    } else {
                        if (r-1 === kingRow && c === kingCol) return true;
                        if (r >= 5 && ((r === kingRow && c-1 === kingCol) || (r === kingRow && c+1 === kingCol))) return true;
                    }
                }
            }
        }
        return false;
    }

    move(fromRow, fromCol, toRow, toCol) {
        if (this.gameOver) return false;
        
        const piece = this.board[fromRow][fromCol];
        if (!piece) return false;

        const isRedPiece = this.isRed(piece);
        if (isRedPiece !== (this.currentTurn === 'red')) return false;

        const validMoves = this.getValidMoves(fromRow, fromCol);
        if (!validMoves.some(m => m.row === toRow && m.col === toCol)) return false;

        // 记录历史
        const captured = this.board[toRow][toCol];
        this.moveHistory.push({
            from: {row: fromRow, col: fromCol},
            to: {row: toRow, col: toCol},
            piece: piece,
            captured: captured
        });

        // 吃掉的子
        if (captured) {
            if (isRedPiece) {
                this.capturedPieces.black.push(captured);
            } else {
                this.capturedPieces.red.push(captured);
            }
        }

        // 执行移动
        this.board[toRow][toCol] = piece;
        this.board[fromRow][fromCol] = '';
        this.lastMove = {from: {row: fromRow, col: fromCol}, to: {row: toRow, col: toCol}};

        // 检查将军
        this.checkPosition = this._isInCheck(this.currentTurn === 'red') 
            ? {row: this._findKing(this.currentTurn === 'red').row, col: this._findKing(this.currentTurn === 'red').col}
            : null;

        // 检查将死
        if (this._isCheckmate(this.currentTurn === 'red')) {
            this.gameOver = true;
            this.winner = this.currentTurn === 'red' ? 'black' : 'red';
        }

        // 切换回合
        this.currentTurn = this.currentTurn === 'red' ? 'black' : 'red';

        return true;
    }

    _findKing(isRed) {
        const king = isRed ? 'K' : 'k';
        for (let r = 0; r < 10; r++) {
            for (let c = 0; c < 9; c++) {
                if (this.board[r][c] === king) return {row: r, col: c};
            }
        }
        return null;
    }

    _isCheckmate(isRed) {
        if (!this._isInCheck(isRed)) return false;
        
        // 检查所有己方棋子是否有合法走法
        for (let r = 0; r < 10; r++) {
            for (let c = 0; c < 9; c++) {
                const piece = this.board[r][c];
                if (!piece) continue;
                if ((isRed && this.isRed(piece)) || (!isRed && this.isBlack(piece))) {
                    const moves = this.getValidMoves(r, c);
                    if (moves.length > 0) return false;
                }
            }
        }
        return true;
    }

    undo() {
        if (this.moveHistory.length === 0) return false;
        const last = this.moveHistory.pop();
        this.board[last.from.row][last.from.col] = last.piece;
        this.board[last.to.row][last.to.col] = last.captured || '';
        this.currentTurn = this.currentTurn === 'red' ? 'black' : 'red';
        this.gameOver = false;
        this.winner = null;
        this.lastMove = this.moveHistory.length > 0 
            ? {
                from: this.moveHistory[this.moveHistory.length-1].from,
                to: this.moveHistory[this.moveHistory.length-1].to
              }
            : null;
        
        // 恢复吃子记录
        if (last.captured) {
            if (this.isRed(last.piece)) {
                this.capturedPieces.black.pop();
            } else {
                this.capturedPieces.red.pop();
            }
        }
        return true;
    }

    serialize() {
        return {
            board: this.board,
            currentTurn: this.currentTurn,
            moveHistory: this.moveHistory,
            capturedPieces: this.capturedPieces,
            gameOver: this.gameOver,
            winner: this.winner,
            lastMove: this.lastMove
        };
    }

    deserialize(data) {
        this.board = data.board;
        this.currentTurn = data.currentTurn;
        this.moveHistory = data.moveHistory;
        this.capturedPieces = data.capturedPieces;
        this.gameOver = data.gameOver;
        this.winner = data.winner;
        this.lastMove = data.lastMove;
    }
}
