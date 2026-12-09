s = input()
position = -1

for i in range(len(s)):
    if i <= position:
        continue

    if s[i] == "#":
        for j in range(i + 1, len(s)):
            if s[j] == "#":
                print(f"{i + 1},{j + 1}")
                position = j
                break