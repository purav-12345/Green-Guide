import pandas as pd

# Load the CSV file
csv_file_path = 'augmented-eco-friendly-products-with-pric.csv'  # Replace with your file path
df = pd.read_csv(csv_file_path)

# Convert the DataFrame to JSON format
json_output = df.to_json(orient='records', lines=True)

# Save to a file (optional)
with open('output.json', 'w') as file:
    file.write(json_output)

# Print the output (optional)
print(json_output)
