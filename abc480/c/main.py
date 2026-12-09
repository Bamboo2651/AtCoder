n, k, t = map(int, input().split())
a = list(map(int, input().split()))

answer = 0
if 0 not in a:
    answer = 1

a.append(t)
a.sort()

last = 0
for time in a:
    if time > t:
        break

    if time == last: # ループ外ですでに計算済みだから飛ばす
        continue

    gap = time - last
    answer += (gap - 1) // k
    last = time

print(answer)