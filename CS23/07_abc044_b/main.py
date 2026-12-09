w = input()
answer = "Yes"

for char in "abcdefghijklmnopqrstuvwxyz":
    count = w.count(char)
    if count % 2 == 1:
        answer = "No"
        break

print(answer)