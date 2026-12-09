n = int(input())
answer = 0

for a in range(1, n):
    answer += (n - 1) // a

print(answer)