n = int(input())
p = [0] + list(map(int, input().split()))

kari = [0] * (n + 1)
# print(kari)
for i in range(1, n + 1):
    room = i
    room = p[room]
    room = p[room]
    kari[i] = room

steps = 2

while steps < n:
    next_kari = [0] * (n + 1)

    for i in range(1, n + 1):
        room = kari[i]     # steps 回分進む
        room = kari[room]  # さらに steps 回分進む
        next_kari[i] = room

    kari = next_kari
    steps *= 2

count = [0] * (n + 1)

for i in range(1, n + 1):
    room = kari[i]
    count[room] += 1
ans = 0
# for i in range(1, n + 1): これだとダメ、コンビネーションの計算式を使って組み合わせを求めたいとダメだった
#     if count[i] >= 2:
#         ans += 1
# print(ans)

for i in range(1, n + 1):
    if count[i] >= 2:
        ans += count[i] * (count[i] - 1) // 2

print(ans)