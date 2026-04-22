# Step 1: Use Node.js
FROM node:18

# Step 2: Set working folder inside container
WORKDIR /app

# Step 3: Copy package files
COPY package*.json ./

# Step 4: Install dependencies
RUN npm install

# Step 5: Copy all frontend code
COPY . .

# Step 6: Start React app
CMD ["npm", "start"]