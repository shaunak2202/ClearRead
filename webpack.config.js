const path = require("path");
const CopyWebpackPlugin = require("copy-webpack-plugin");

module.exports = (env, argv) => ({
  entry: {
    content: "./src/content/content.js",
    background: "./src/background/background.js",
    "popup-page": "./src/popup-page/popup-page.js",
  },
  output: {
    path: path.resolve(__dirname, "dist"),
    filename: "[name].js",
    clean: true,
  },
  devtool: argv.mode === "production" ? false : "source-map",
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /node_modules/,
        use: {
          loader: "babel-loader",
          options: {
            presets: [
              ["@babel/preset-env", { targets: { chrome: "120" } }],
              ["@babel/preset-react", { pragma: "h", pragmaFrag: "Fragment" }],
            ],
          },
        },
      },
      {
        test: /\.json$/,
        type: "json",
      },
    ],
  },
  plugins: [
    new CopyWebpackPlugin({
      patterns: [
        { from: "src/popup-ui/styles.css", to: "styles.css" },
        { from: "icons", to: "icons" },
      ],
    }),
  ],
  resolve: {
    extensions: [".js", ".jsx"],
    alias: {
      react: "preact/compat",
      "react-dom": "preact/compat",
    },
  },
});
