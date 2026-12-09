h, w, x, y = map(int, input().split())
grid = [input() for _ in range(h)]

x -= 1
y -= 1
answer = 1

# 上
for row in range(x - 1, -1, -1):
    if grid[row][y] == "#":
        break
    answer += 1

# 下
for row in range(x + 1, h):
    if grid[row][y] == "#":
        break
    answer += 1

# 左
for col in range(y - 1, -1, -1):
    if grid[x][col] == "#":
        break
    answer += 1

# 右
for col in range(y + 1, w):
    if grid[x][col] == "#":
        break
    answer += 1

print(answer)