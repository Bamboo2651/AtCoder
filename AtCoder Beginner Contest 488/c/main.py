n = int(input())
s = input()

k = s.count("1")
zeros = s[:k].count("0")
answer = zeros

left = 0
for right in range(k, n):
    if s[left] == "0":
        zeros -= 1

    if s[right] == "0":
        zeros += 1

    if zeros < answer:
        answer = zeros

    left += 1

print(answer)