n = int(input())
a = list(map(int, input().split()))
s_box = []
for _ in range(n-1):
    s,t = map(int, input().split())
    s_box.append((s,t))
# print(s_box)

for i in range(n-1):
    if a[i] >= s_box[i][0]:
        kai = a[i] // s_box[i][0]
        a[i] -= s_box[i][0] * kai
        a[i + 1] += s_box[i][1] * kai

print(a[-1])